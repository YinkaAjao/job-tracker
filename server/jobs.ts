import { Router, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { isDirect } from '../shared/apply.ts';
import { isStarter, moneyRequest, warnings, yearsAsked } from '../shared/checks.ts';
import { FIELD_IDS, readField } from '../shared/fields.ts';
import { dedupe, jobKey, LEVELS, PASTED, rankJobs, reach, skillGaps, STRONG, variety, withinReach, type HiddenJob, type Job, type JobDetails, type Listed, type Matches, type Profile } from '../shared/match.ts';
import { isRemote } from '../shared/pasted.ts';
import { COUNTRIES, readPlaces } from '../shared/places.ts';
import { readRequirements, SKILL_NAMES } from '../shared/skills.ts';
import type { User } from '../shared/types.ts';
import { applyEmails, howToApply, readableText, summarise } from './advert.ts';
import { addEmployer } from './companies.ts';
import type { Db } from './db.ts';
import { feedsFor, readLevel, readType, type Get } from './feeds.ts';

const SHOWN = 80;
const known = new Set(SKILL_NAMES);
const countries = new Set(COUNTRIES.map((c) => c.code));

const profileBody = z.object({
  skills: z.array(z.string()).max(500).transform((all) => [...new Set(all)].filter((s) => known.has(s))),
  country: z.string().refine((c) => countries.has(c), 'Choose your country.'),
  level: z.enum(LEVELS),
  fields: z.array(z.enum(FIELD_IDS)).max(FIELD_IDS.length).transform((all) => [...new Set(all)]).default([]),
});
const matchesQuery = z.object({
  elsewhere: z.literal('1').optional(),
  /** One kind of work, or `all`, instead of the ones in the profile. */
  field: z.enum(['all', ...FIELD_IDS]).optional(),
  where: z.enum(['remote', 'onsite']).optional(),
  /** Only adverts that say what they pay. */
  paid: z.literal('1').optional(),
  /** Only jobs asking for little or no experience. */
  starter: z.literal('1').optional(),
  /** Only adverts posted in this many days. */
  posted: z.enum(['1', '7', '30', '90']).optional(),
  /** Only adverts on the employer's own site. */
  direct: z.literal('1').optional(),
  q: z.string().trim().max(100).toLowerCase().default(''),
});
const saveBody = z.object({ stage: z.enum(['saved', 'applied']).default('saved'), appliedOn: z.iso.date().nullable().default(null) }).default({ stage: 'saved', appliedOn: null });

const text = (max: number) => z.string().trim().max(max);
const pastedBody = z.object({
  text: text(15_000).min(40, 'Paste the whole advert, so there is enough to compare with your skills.'),
  title: text(160).min(1, 'Enter the job title.'),
  company: text(120).min(1, 'Enter the company name.'),
  location: text(120).default(''),
  link: text(2000).refine((v) => v === '' || (/^https?:\/\//i.test(v) && URL.canParse(v)), 'Links must start with http:// or https://').default(''),
  closesOn: z.union([z.literal(''), z.iso.date('Enter a valid closing date.')]).default(''),
});
const MOST_PASTED = 200;
const utcToday = () => new Date().toISOString().slice(0, 10);

const JOB = `j.id, j.source, j.url, j.title, j.company, j.field, j.level, j.kind, j.places, j.location, j.remote, j.skills, j.choices, j.years, j.asks_money as "asksMoney", j.salary <> '' as paid, to_char(j.posted_at at time zone 'utc', 'YYYY-MM-DD') as "postedAt"`;
const EXTRA = `j.type, j.salary, j.summary, to_char((j.expires_at - case when j.user_id is null then interval '0' else interval '1 day' end) at time zone 'utc', 'YYYY-MM-DD') as "closesAt"`;
/** Adverts someone pasted are private to them. */
const VISIBLE = (user: string) => `(j.user_id is null or j.user_id = ${user})`;
/** Jobs someone has hidden that are still open. Closed ones are deleted, and their hidden mark goes with them. */
const HIDDEN = 'from hidden_jobs h join jobs j on j.id = h.job_id where h.user_id = $1 and (j.expires_at is null or j.expires_at > now())';
type Extra = Pick<Listed, 'id' | 'type' | 'salary' | 'summary' | 'closesAt'>;

export function jobRoutes(db: Db, refresh: () => void, get: Get) {
  const api = Router();
  const owner = (res: Response) => (res.locals.user as User).id;
  const getProfile = async (userId: string) => (await db.query<Profile>('select skills, country, level, fields from profiles where user_id = $1', [userId]))[0] ?? null;

  /** Everything about one job, if this person is allowed to see it. */
  async function details(id: string, userId: string): Promise<JobDetails | null> {
    const [row] = await db.query<Job & Extra & { description: string }>(`select ${JOB}, ${EXTRA}, j.description from jobs j where j.id = $1 and ${VISIBLE('$2')}`, [id, userId]);
    const profile = await getProfile(userId);
    if (!row || !profile) return null;
    const { type, salary, summary, closesAt, description, ...job } = row;
    const money = moneyRequest(description);
    job.asksMoney = money !== null;
    return { ...rankJobs([job], profile)[0]!, more: 0, warnings: warnings(job, profile.level, utcToday()), moneyRequest: money, type, salary, summary, closesAt, description, howToApply: howToApply(description), emails: applyEmails(description, job.source === PASTED) };
  }

  api.param('id', (_req, res, next, id) => {
    if (!z.uuid().safeParse(id).success) { res.status(404).json({ error: 'That job is no longer listed.' }); return; }
    next();
  });

  api.put('/profile', async (req, res) => {
    const { skills, country, level, fields } = profileBody.parse(req.body);
    await db.query(
      `insert into profiles (user_id, skills, country, level, fields) values ($1, $2, $3, $4, $5)
       on conflict (user_id) do update set skills = excluded.skills, country = excluded.country, level = excluded.level, fields = excluded.fields`, [owner(res), skills, country, level, fields]);
    refresh();
    res.json({ profile: { skills, country, level, fields } satisfies Profile });
  });

  api.get('/matches', async (req, res) => {
    const { elsewhere, field, where, paid, starter, posted, direct, q } = matchesQuery.parse(req.query);
    const profile = await getProfile(owner(res));
    if (!profile) { res.json({ profile, jobs: [], total: 0, reachable: 0, strong: 0, gaps: [], collecting: false, checkedAt: null, hidden: 0 } satisfies Matches); return; }
    const fields = field === 'all' ? [] : field ? [field] : profile.fields;
    // Narrowed down in the database, so we only transfer jobs that could be shown.
    const all = await db.query<Job>(
      `select ${JOB} from jobs j where (j.expires_at is null or j.expires_at > now())
       and case when j.user_id is null then j.seen_at > now() - interval '7 days' and j.posted_at > now() - interval '1 year'
         and (cardinality($2::text[]) = 0 or j.field = any($2)) and ($3 or (j.places is null and j.remote) or j.places && array[$4, '*'])
         -- Your own pasted adverts show whatever kind of work they are, unless you picked one.
         else j.user_id = $1 and ($5::text is null or j.field = $5) end
       and not exists (select 1 from hidden_jobs h where h.job_id = j.id and h.user_id = $1)
       and not exists (select 1 from applications a where a.job_id = j.id and a.user_id = $1)`, [owner(res), fields, elsewhere === '1', profile.country, field && field !== 'all' ? field : null]);
    // Hiding or saving a job covers its copies on other sites too.
    const done = new Set((await db.query<{ company: string; title: string }>(
      'select company, title from jobs where id in (select job_id from hidden_jobs where user_id = $1 union select job_id from applications where user_id = $1)', [owner(res)])).map(jobKey));
    const unique = [...all.filter((j) => j.source === PASTED), ...dedupe(all.filter((j) => j.source !== PASTED && !done.has(jobKey(j))), profile.country)];
    const possible = unique.filter((job) => reach(job, profile.country) !== 'closed');
    const since = posted ? new Date(Date.now() - Number(posted) * 86_400_000).toISOString().slice(0, 10) : '';
    const ranked = rankJobs(elsewhere ? unique : possible, profile).filter((job) => (!where || job.remote === (where === 'remote')) && (!paid || job.paid) && (!starter || isStarter(job)) && (!direct || isDirect(job)) && job.postedAt >= since)
      .filter((job) => !q || [job.title, job.company, job.location, ...job.have, ...job.missing].some((t) => t.toLowerCase().includes(q)));
    const reachable = withinReach(possible, profile.level);
    // A search is often for one company, so that shows everything.
    const top = q ? ranked.slice(0, SHOWN).map((job) => ({ ...job, more: 0 })) : variety(ranked, SHOWN);
    const extras = new Map((await db.query<Extra>(`select j.id, ${EXTRA} from jobs j where j.id = any($1)`, [top.map((j) => j.id)])).map((e) => [e.id, e]));
    const [runs] = await db.query<{ tried: boolean; checkedAt: string | null }>(
      'select count(*) filter (where feed = any($1)) = cardinality($1::text[]) as tried, max(ok_at)::text as "checkedAt" from feed_runs', [feedsFor(profile.country)]);
    const [{ hidden }] = await db.query<{ hidden: number }>(`select count(*)::int as hidden ${HIDDEN}`, [owner(res)]) as [{ hidden: number }];
    res.json({
      profile, jobs: top.flatMap((job) => { const extra = extras.get(job.id); return extra ? [{ ...job, ...extra, warnings: warnings(job, profile.level, utcToday()) }] : []; }), total: ranked.length, reachable: reachable.length, strong: ranked.filter((j) => j.score >= STRONG).length,
      gaps: q ? [] : skillGaps(reachable, profile), collecting: !runs!.tried, checkedAt: runs!.checkedAt, hidden,
    } satisfies Matches);
  });

  api.get('/jobs/:id', async (req, res) => {
    const job = await details(req.params.id as string, owner(res));
    if (!job) { res.status(404).json({ error: 'That job is no longer listed.' }); return; }
    res.json({ job });
  });

  api.post('/jobs', async (req, res) => {
    const b = pastedBody.parse(req.body), userId = owner(res);
    if (!(await getProfile(userId))) { res.status(409).json({ error: 'Add your skills first, so there is something to compare.' }); return; }
    const [{ count }] = await db.query<{ count: number }>('select count(*)::int as count from jobs where user_id = $1', [userId]) as [{ count: number }];
    if (count >= MOST_PASTED) { res.status(409).json({ error: `You can keep ${MOST_PASTED} pasted adverts. Older ones are removed after 90 days.` }); return; }
    const description = readableText(b.text), { skills, choices } = readRequirements(`${b.title}\n${b.text}`), type = readType(b.title, b.text.slice(0, 1500));
    const [row] = await db.query<{ id: string }>(
      `insert into jobs (user_id, source, source_id, url, title, company, field, type, summary, description, level, kind, places, location, remote, skills, choices, posted_at, expires_at, years, asks_money)
       values ($1, $2, gen_random_uuid()::text, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb, now(), ($17::date + 1)::timestamp at time zone 'utc', $18, $19) returning id`,
      [userId, PASTED, b.link, b.title, b.company, readField(b.title, [], b.text), type, summarise('', description), description, readLevel(b.title, '', b.text), type === 'Internship' ? 'internship' : type === 'Contract' ? 'contract' : 'job',
        readPlaces(b.location), b.location, isRemote(b.title, b.location), skills, JSON.stringify(choices), b.closesOn || null, yearsAsked(b.text), moneyRequest(description) !== null]);
    res.status(201).json({ job: await details(row!.id, userId) });
  });

  // Copies the job onto the board, so it stays there after the advert is taken down.
  api.post('/jobs/:id/save', async (req, res) => {
    const { stage, appliedOn } = saveBody.parse(req.body);
    const [row] = await db.query<{ id: string }>(
      `with a as (insert into applications (user_id, job_id, company, role, kind, location, link, stage, applied_on)
         select $1, id, company, title, kind, location, url, $3::text, case when $3::text = 'applied' then $4::date end from jobs j where id = $2 and ${VISIBLE('$1')}
         on conflict (user_id, job_id) do nothing returning id, stage),
       e as (insert into stage_events (application_id, stage) select id, stage from a)
       select id from a`, [owner(res), req.params.id, stage, appliedOn]);
    if (!row && !(await db.query(`select 1 from jobs j where id = $1 and ${VISIBLE('$2')}`, [req.params.id, owner(res)])).length) { res.status(404).json({ error: 'That job is no longer listed.' }); return; }
    res.status(204).end();
  });

  const addLimit = rateLimit({ windowMs: 60 * 60_000, limit: 20, keyGenerator: (_req, res) => owner(res as Response), message: { error: 'You’ve added a lot of companies. Try again in an hour.' } });
  api.post('/companies', addLimit, async (req, res) => {
    const { company } = z.object({ company: text(300).min(2, 'Enter a company name or a link.') }).parse(req.body);
    const profile = await getProfile(owner(res));
    if (!profile) { res.status(409).json({ error: 'Add your skills first, so there is something to compare.' }); return; }
    try {
      const added = await addEmployer(db, get, company, profile.country);
      if (added) res.json(added); else res.status(404).json({ error: 'We can’t read that company’s jobs.' });
    } catch (e) {
      console.error(`Could not add a company: ${(e as Error).message}`);
      res.status(502).json({ error: 'That company’s job page isn’t answering. Try again in a few minutes.' });
    }
  });

  api.get('/hidden', async (_req, res) => {
    res.json({ jobs: await db.query<HiddenJob>(`select j.id, j.title, j.company ${HIDDEN} order by j.title, j.id`, [owner(res)]) });
  });

  api.post('/jobs/:id/hide', async (req, res) => {
    await db.query('insert into hidden_jobs (user_id, job_id) select $1, id from jobs where id = $2 and (user_id is null or user_id = $1) on conflict do nothing', [owner(res), req.params.id]);
    res.status(204).end();
  });

  api.delete('/jobs/:id/hide', async (req, res) => {
    await db.query('delete from hidden_jobs where user_id = $1 and job_id = $2', [owner(res), req.params.id]);
    res.status(204).end();
  });

  return api;
}
