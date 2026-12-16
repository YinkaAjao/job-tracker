import { Router, type Response } from 'express';
import { z } from 'zod';
import { FIELD_IDS } from '../shared/fields.ts';
import { dedupe, LEVELS, rankJobs, skillGaps, STRONG, withinReach, type Job, type JobDetails, type Listed, type Matches, type Profile } from '../shared/match.ts';
import { access, COUNTRIES } from '../shared/places.ts';
import { SKILL_NAMES } from '../shared/skills.ts';
import type { User } from '../shared/types.ts';
import { howToApply } from './advert.ts';
import type { Db } from './db.ts';
import { feedsFor } from './feeds.ts';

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
  q: z.string().trim().max(100).toLowerCase().default(''),
});
const saveBody = z.object({ stage: z.enum(['saved', 'applied']).default('saved'), appliedOn: z.iso.date().nullable().default(null) }).default({ stage: 'saved', appliedOn: null });

const JOB = `j.id, j.source, j.url, j.title, j.company, j.field, j.level, j.kind, j.places, j.location, j.remote, j.skills, j.choices, to_char(j.posted_at at time zone 'utc', 'YYYY-MM-DD') as "postedAt"`;
const EXTRA = `j.type, j.salary, j.summary, to_char(j.expires_at at time zone 'utc', 'YYYY-MM-DD') as "closesAt"`;
type Extra = Pick<Listed, 'id' | 'type' | 'salary' | 'summary' | 'closesAt'>;

export function jobRoutes(db: Db, refresh: () => void) {
  const api = Router();
  const owner = (res: Response) => (res.locals.user as User).id;
  const getProfile = async (userId: string) => (await db.query<Profile>('select skills, country, level, fields from profiles where user_id = $1', [userId]))[0] ?? null;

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
    const { elsewhere, field, q } = matchesQuery.parse(req.query);
    const profile = await getProfile(owner(res));
    if (!profile) { res.json({ profile, jobs: [], total: 0, reachable: 0, strong: 0, gaps: [], collecting: false, checkedAt: null } satisfies Matches); return; }
    const fields = field === 'all' ? [] : field ? [field] : profile.fields;
    // Narrowed down in the database, so we only transfer jobs that could be shown.
    const all = await db.query<Job>(
      `select ${JOB} from jobs j where (j.expires_at is null or j.expires_at > now()) and j.seen_at > now() - interval '7 days'
       and (cardinality($2::text[]) = 0 or j.field = any($2))
       and ($3 or (j.places is null and j.remote) or j.places && array[$4, '*'])
       and not exists (select 1 from hidden_jobs h where h.job_id = j.id and h.user_id = $1)
       and not exists (select 1 from applications a where a.job_id = j.id and a.user_id = $1)`, [owner(res), fields, elsewhere === '1', profile.country]);
    const unique = dedupe(all, profile.country);
    const possible = unique.filter((job) => access(job, profile.country) !== 'closed');
    const ranked = rankJobs(elsewhere ? unique : possible, profile).filter((job) => !q || [job.title, job.company, ...job.have, ...job.missing].some((t) => t.toLowerCase().includes(q)));
    const reachable = withinReach(possible, profile.level);
    const top = ranked.slice(0, SHOWN);
    const extras = new Map((await db.query<Extra>(`select j.id, ${EXTRA} from jobs j where j.id = any($1)`, [top.map((j) => j.id)])).map((e) => [e.id, e]));
    const [runs] = await db.query<{ tried: boolean; checkedAt: string | null }>(
      'select count(*) filter (where feed = any($1)) = cardinality($1::text[]) as tried, max(ok_at)::text as "checkedAt" from feed_runs', [feedsFor(profile.country)]);
    res.json({
      profile, jobs: top.flatMap((job) => { const extra = extras.get(job.id); return extra ? [{ ...job, ...extra }] : []; }), total: ranked.length, reachable: reachable.length, strong: ranked.filter((j) => j.score >= STRONG).length,
      gaps: skillGaps(reachable, profile).slice(0, 12), collecting: !runs!.tried, checkedAt: runs!.checkedAt,
    } satisfies Matches);
  });

  api.get('/jobs/:id', async (req, res) => {
    const [row] = await db.query<Job & Extra & { description: string }>(`select ${JOB}, ${EXTRA}, j.description from jobs j where j.id = $1`, [req.params.id]);
    const profile = await getProfile(owner(res));
    if (!row || !profile) { res.status(404).json({ error: 'That job is no longer listed.' }); return; }
    const { type, salary, summary, closesAt, description, ...job } = row;
    res.json({ job: { ...rankJobs([job], profile)[0]!, type, salary, summary, closesAt, description, howToApply: howToApply(description) } satisfies JobDetails });
  });

  // Copies the job onto the board, so it stays there after the advert is taken down.
  api.post('/jobs/:id/save', async (req, res) => {
    const { stage, appliedOn } = saveBody.parse(req.body);
    const [row] = await db.query<{ id: string }>(
      `with a as (insert into applications (user_id, job_id, company, role, kind, location, link, stage, applied_on)
         select $1, id, company, title, kind, location, url, $3::text, case when $3::text = 'applied' then $4::date end from jobs where id = $2
         on conflict (user_id, job_id) do nothing returning id, stage),
       e as (insert into stage_events (application_id, stage) select id, stage from a)
       select id from a`, [owner(res), req.params.id, stage, appliedOn]);
    if (!row && !(await db.query('select 1 from jobs where id = $1', [req.params.id])).length) { res.status(404).json({ error: 'That job is no longer listed.' }); return; }
    res.status(204).end();
  });

  api.post('/jobs/:id/hide', async (req, res) => {
    await db.query('insert into hidden_jobs (user_id, job_id) select $1, id from jobs where id = $2 on conflict do nothing', [owner(res), req.params.id]);
    res.status(204).end();
  });

  api.delete('/jobs/:id/hide', async (req, res) => {
    await db.query('delete from hidden_jobs where user_id = $1 and job_id = $2', [owner(res), req.params.id]);
    res.status(204).end();
  });

  return api;
}
