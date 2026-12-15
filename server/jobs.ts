import { Router, type Response } from 'express';
import { z } from 'zod';
import { dedupe, LEVELS, rankJobs, skillGaps, STRONG, withinReach, type Job, type Matches, type Profile } from '../shared/match.ts';
import { access, COUNTRIES } from '../shared/places.ts';
import { SKILL_NAMES } from '../shared/skills.ts';
import type { User } from '../shared/types.ts';
import type { Db } from './db.ts';
import { countryKey } from './feeds.ts';

const SHOWN = 80;
const known = new Set(SKILL_NAMES);
const countries = new Set(COUNTRIES.map((c) => c.code));

const profileBody = z.object({
  skills: z.array(z.string()).max(200).transform((all) => [...new Set(all)].filter((s) => known.has(s))),
  country: z.string().refine((c) => countries.has(c), 'Choose your country.'),
  level: z.enum(LEVELS),
});

const JOB = `select id, source, url, title, company, level, kind, places, location, remote, skills, choices, summary, to_char(posted_at at time zone 'utc', 'YYYY-MM-DD') as "postedAt" from jobs`;

export function jobRoutes(db: Db, refresh: () => void) {
  const api = Router();
  const owner = (res: Response) => (res.locals.user as User).id;
  const getProfile = async (userId: string) => (await db.query<Profile>('select skills, country, level from profiles where user_id = $1', [userId]))[0] ?? null;

  api.param('id', (_req, res, next, id) => {
    if (!z.uuid().safeParse(id).success) { res.status(404).json({ error: 'That job is no longer listed.' }); return; }
    next();
  });

  api.put('/profile', async (req, res) => {
    const { skills, country, level } = profileBody.parse(req.body);
    await db.query(
      `insert into profiles (user_id, skills, country, level) values ($1, $2, $3, $4)
       on conflict (user_id) do update set skills = excluded.skills, country = excluded.country, level = excluded.level`, [owner(res), skills, country, level]);
    refresh();
    res.json({ profile: { skills, country, level } satisfies Profile });
  });

  api.get('/matches', async (req, res) => {
    const profile = await getProfile(owner(res));
    if (!profile) { res.json({ profile, jobs: [], total: 0, reachable: 0, strong: 0, gaps: [], collecting: false, checkedAt: null } satisfies Matches); return; }
    const elsewhere = req.query.elsewhere === '1';
    const all = await db.query<Job>(
      `${JOB} j where (expires_at is null or expires_at > now())
       and not exists (select 1 from hidden_jobs h where h.job_id = j.id and h.user_id = $1)
       and not exists (select 1 from applications a where a.job_id = j.id and a.user_id = $1)`, [owner(res)]);
    const unique = dedupe(all, profile.country);
    const possible = unique.filter((job) => access(job, profile.country) !== 'closed');
    const ranked = rankJobs(elsewhere ? unique : possible, profile);
    const reachable = withinReach(possible, profile.level);
    const [runs] = await db.query<{ tried: boolean; checkedAt: string | null }>(
      'select coalesce(bool_or(feed = $1), false) as tried, max(ok_at)::text as "checkedAt" from feed_runs', [countryKey(profile.country)]);
    res.json({
      profile, jobs: ranked.slice(0, SHOWN), total: ranked.length, reachable: reachable.length, strong: ranked.filter((j) => j.score >= STRONG).length,
      gaps: skillGaps(reachable, profile).slice(0, 12), collecting: !runs!.tried, checkedAt: runs!.checkedAt,
    } satisfies Matches);
  });

  // Copies the job onto the board, so it stays there after the advert is taken down.
  api.post('/jobs/:id/save', async (req, res) => {
    const [row] = await db.query<{ id: string }>(
      `with a as (insert into applications (user_id, job_id, company, role, kind, location, link)
         select $1, id, company, title, kind, location, url from jobs where id = $2
         on conflict (user_id, job_id) do nothing returning id, stage),
       e as (insert into stage_events (application_id, stage) select id, stage from a)
       select id from a`, [owner(res), req.params.id]);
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
