import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import { KINDS, SAMPLES, STAGES, type Application, type User } from '../shared/types.ts';
import { checkPassword, currentUser, endSession, hashPassword, requireUser, startSession } from './auth.ts';
import type { Db } from './db.ts';
import { createDemoUser } from './demo.ts';
import { jobRoutes } from './jobs.ts';

const credentials = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.')),
  password: z.string().min(10, 'Use at least 10 characters for your password.').max(200),
});

const text = (max: number) => z.string().trim().max(max);
const date = z.iso.date('Enter a valid date.').nullable();
const fields = z.object({
  company: text(120).min(1, 'Enter the company name.'),
  role: text(160).min(1, 'Enter the role.'),
  kind: z.enum(KINDS),
  location: text(120),
  // Only web links: anything else, such as javascript:, could run code when clicked.
  link: text(2000).refine((v) => v === '' || (/^https?:\/\//i.test(v) && URL.canParse(v)), 'Links must start with http:// or https://'),
  notes: text(10_000),
  stage: z.enum(STAGES),
  appliedOn: date,
  followUpOn: date,
  followUpNote: text(300),
  followedUpOn: date,
});
const createBody = fields.partial().required({ company: true, role: true });
const patchBody = fields.partial();

const COLUMN = {
  company: 'company', role: 'role', kind: 'kind', location: 'location', link: 'link', notes: 'notes',
  stage: 'stage', appliedOn: 'applied_on', followUpOn: 'follow_up_on', followUpNote: 'follow_up_note', followedUpOn: 'followed_up_on',
} as const satisfies Record<keyof z.infer<typeof fields>, string>;

const SELECT = `select a.id, a.company, a.role, a.kind, a.location, a.link, a.notes, a.stage,
  a.applied_on::text as "appliedOn", a.follow_up_on::text as "followUpOn", a.follow_up_note as "followUpNote", a.followed_up_on::text as "followedUpOn", a.created_at::text as "createdAt", a.job_id as "jobId",
  (select e.stage from stage_events e where e.application_id = a.id and e.stage not in ('rejected', 'no_reply') order by e.id desc limit 1) as "lastActiveStage"
  from applications a`;

export function createApp(db: Db, { secure = false, authLimit = 20, refreshJobs = () => {} }: { secure?: boolean; authLimit?: number; refreshJobs?: () => void } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (secure) app.set('trust proxy', 1);
  // The dev server needs inline scripts, so the strict content policy applies in production only.
  app.use(helmet(secure ? {} : { contentSecurityPolicy: false, strictTransportSecurity: false }));
  app.use(express.json({ limit: '50kb' }));

  const limit = rateLimit({ windowMs: 15 * 60_000, limit: authLimit, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Try again in a few minutes.' } });
  const owner = (res: Response) => (res.locals.user as User).id;
  const getOne = async (id: string, userId: string) =>
    (await db.query<Application>(`${SELECT} where a.id = $1 and a.user_id = $2`, [id, userId]))[0];

  app.get('/api/health', async (_req, res) => { await db.query('select 1'); res.json({ ok: true }); });

  app.get('/api/me', async (req, res) => { res.json({ user: await currentUser(db, req) }); });

  app.post('/api/signup', limit, async (req, res) => {
    const { email, password } = credentials.parse(req.body);
    const [user] = await db.query<{ id: string }>(
      'insert into users (email, password_hash) values ($1, $2) on conflict (email) do nothing returning id', [email, await hashPassword(password)]);
    if (!user) { res.status(409).json({ error: 'That email already has an account. Sign in instead.' }); return; }
    await startSession(db, res, user.id, secure);
    res.status(201).json({ user: { id: user.id, email, isDemo: false } satisfies User });
  });

  // Checked when the email is unknown, so both cases take the same time.
  const decoy = hashPassword('no such account');
  app.post('/api/login', limit, async (req, res) => {
    const { email, password } = z.object({ email: text(320).toLowerCase(), password: z.string().max(200) }).parse(req.body);
    const [user] = await db.query<{ id: string; password_hash: string }>('select id, password_hash from users where email = $1', [email]);
    const matches = await checkPassword(password, user?.password_hash ?? (await decoy));
    if (!user || !matches) { res.status(401).json({ error: 'Email or password is incorrect.' }); return; }
    await startSession(db, res, user.id, secure);
    res.json({ user: { id: user.id, email, isDemo: false } satisfies User });
  });

  app.post('/api/demo', limit, async (req, res) => {
    const { sample } = z.object({ sample: z.enum(SAMPLES).default('software') }).default({ sample: 'software' }).parse(req.body);
    const id = await createDemoUser(db, sample);
    refreshJobs();
    await startSession(db, res, id, secure, 1);
    res.status(201).json({ user: { id, email: null, isDemo: true } satisfies User });
  });

  app.post('/api/logout', async (req, res) => { await endSession(db, req, res, secure); res.status(204).end(); });

  const api = express.Router();
  api.use(requireUser(db));
  api.param('id', (_req, res, next, id) => {
    if (!z.uuid().safeParse(id).success) { res.status(404).json({ error: 'Application not found.' }); return; }
    next();
  });

  api.get('/', async (_req, res) => {
    res.json({ applications: await db.query<Application>(`${SELECT} where a.user_id = $1 order by a.created_at desc, a.id`, [owner(res)]) });
  });

  api.post('/', async (req, res) => {
    const body = createBody.parse(req.body);
    const keys = Object.keys(body) as (keyof typeof COLUMN)[];
    const [row] = await db.query<{ id: string }>(
      `with a as (insert into applications (user_id, ${keys.map((k) => COLUMN[k]).join(', ')})
         values ($1, ${keys.map((_, i) => `$${i + 2}`).join(', ')}) returning id, stage),
       e as (insert into stage_events (application_id, stage) select id, stage from a)
       select id from a`, [owner(res), ...keys.map((k) => body[k])]);
    res.status(201).json({ application: await getOne(row!.id, owner(res)) });
  });

  api.patch('/:id', async (req, res) => {
    const body = patchBody.parse(req.body);
    const keys = Object.keys(body) as (keyof typeof COLUMN)[];
    const id = req.params.id as string;
    if (keys.length) {
      // One statement, so the stage and its history can't disagree.
      await db.query(
        `with old as (select id, stage from applications where id = $1 and user_id = $2 for update),
         new as (update applications a set ${keys.map((k, i) => `${COLUMN[k]} = $${i + 3}`).join(', ')} from old where a.id = old.id returning a.id, a.stage)
         insert into stage_events (application_id, stage) select new.id, new.stage from new join old on old.id = new.id where new.stage <> old.stage`,
        [id, owner(res), ...keys.map((k) => body[k])]);
    }
    const application = await getOne(id, owner(res));
    if (!application) { res.status(404).json({ error: 'Application not found.' }); return; }
    res.json({ application });
  });

  api.delete('/:id', async (req, res) => {
    const rows = await db.query('delete from applications where id = $1 and user_id = $2 returning id', [req.params.id, owner(res)]);
    if (!rows.length) { res.status(404).json({ error: 'Application not found.' }); return; }
    res.status(204).end();
  });

  app.use('/api/applications', api);
  app.use('/api', requireUser(db), jobRoutes(db, refreshJobs));
  app.use('/api', (_req, res) => { res.status(404).json({ error: 'Not found.' }); });
  return app;
}

/** Add last, after any static files. */
export function handleErrors(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof z.ZodError) { res.status(400).json({ error: err.issues[0]?.message ?? 'Check the form and try again.' }); return; }
  const status = (err as { status?: number }).status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong. Try again.' : 'That request could not be read.' });
}
