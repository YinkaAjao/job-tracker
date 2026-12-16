import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp, handleErrors } from '../server/app.ts';
import type { Db } from '../server/db.ts';
import { testDb } from './db.ts';
import { createRefresher, plainText, readLevel, toListing, type Raw } from '../server/feeds.ts';

const now = Math.floor(Date.now() / 1000);
const advert = (title: string, where: string[], text: string) => ({
  guid: `https://himalayas.app/${title}`, title, companyName: 'Fernway', description: `<p>${text}</p>`, pubDate: now, expiryDate: now + 86_400, locationRestrictions: where, seniority: ['Entry-level'], employmentType: 'Full Time',
});
const calls: string[] = [];
/** Stands in for the job boards, so tests never touch the network. */
async function fakeBoards(url: string) {
  calls.push(url);
  if (url.includes('remoteok')) throw new Error('remoteok.com answered 503');
  if (url.includes('jobicy')) return { jobs: [] };
  if (url.includes('arbeitnow')) return { data: [{ slug: 'berlin', url: 'https://www.arbeitnow.com/berlin', title: 'Backend Developer', company_name: 'Quillstack', description: 'Python, Django, SQL', created_at: now, location: 'Berlin, Germany', remote: false, job_types: [] }] };
  if (url.includes('country=RW')) return { jobs: [advert('Junior Web Developer', ['Rwanda', 'Kenya'], 'React, Node.js, SQL and Docker')] };
  return { jobs: [advert('Software Engineer', [], 'React, Node.js, SQL and Git'), advert('Sales Manager', [], 'Sell SQL tools')] };
}

let db: Db, app: Express, refresh: () => Promise<void>;
beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  db = await testDb();
  refresh = createRefresher(db, { get: fakeBoards, gap: 0 });
  app = createApp(db, { authLimit: 1000 });
  app.use(handleErrors);
});
afterAll(() => db.close());

let n = 0;
async function signedIn(profile: object | null = { skills: ['React', 'Node.js', 'PostgreSQL'], country: 'RW', level: 'entry' }) {
  const agent = request.agent(app);
  await agent.post('/api/signup').send({ email: `user${++n}@example.com`, password: 'correct horse' }).expect(201);
  if (profile) await agent.put('/api/profile').send(profile).expect(200);
  return agent;
}

describe('matches', () => {
  it('asks for a profile first', async () => {
    await request(app).get('/api/matches').expect(401);
    expect((await (await signedIn(null)).get('/api/matches')).body).toMatchObject({ profile: null, jobs: [] });
  });

  it('collects, filters by country and ranks', async () => {
    const agent = await signedIn();
    expect((await agent.get('/api/matches')).body.collecting).toBe(true);
    await refresh();
    const here = (await agent.get('/api/matches')).body;
    expect(here.collecting).toBe(false);
    expect(here.jobs.map((j: { title: string }) => j.title)).toEqual(['Junior Web Developer', 'Software Engineer']);
    expect(here.jobs[0]).toMatchObject({ score: 75, have: ['React', 'Node.js', 'SQL'], missing: ['Docker'], source: 'Himalayas' });
    const everywhere = (await agent.get('/api/matches?elsewhere=1')).body;
    expect(everywhere.total).toBe(3);
    expect(everywhere.gaps).toEqual(here.gaps);
  });

  it('reads each board only once in six hours, and carries on when one is down', async () => {
    const before = calls.length;
    await refresh();
    expect(calls).toHaveLength(before);
    expect(await db.query("select error from feed_runs where feed = 'remoteok'")).toEqual([{ error: 'remoteok.com answered 503' }]);
  });

  it('saves a job to the board once, and keeps it when the advert goes', async () => {
    const agent = await signedIn();
    const job = (await agent.get('/api/matches')).body.jobs[0];
    await agent.post(`/api/jobs/${job.id}/save`).expect(204);
    await agent.post(`/api/jobs/${job.id}/save`).expect(204);
    expect((await agent.get('/api/matches')).body.jobs.map((j: { id: string }) => j.id)).not.toContain(job.id);
    await db.query('delete from jobs where id = $1', [job.id]);
    const board = (await agent.get('/api/applications')).body.applications;
    expect(board).toHaveLength(1);
    expect(board[0]).toMatchObject({ role: job.title, company: 'Fernway', stage: 'saved', link: job.url, lastActiveStage: 'saved' });
    await agent.post(`/api/jobs/${job.id}/save`).expect(404);
  });

  it('hides a job for one person only, and can undo it', async () => {
    const [me, other] = [await signedIn(), await signedIn()];
    const { jobs, total } = (await me.get('/api/matches')).body;
    await me.post(`/api/jobs/${jobs[0].id}/hide`).expect(204);
    expect((await me.get('/api/matches')).body.total).toBe(total - 1);
    expect((await other.get('/api/matches')).body.total).toBe(total);
    await me.delete(`/api/jobs/${jobs[0].id}/hide`).expect(204);
    expect((await me.get('/api/matches')).body.total).toBe(total);
  });

  it('rejects an unknown country and drops unknown skills', async () => {
    const agent = await signedIn(null);
    await agent.put('/api/profile').send({ skills: ['React'], country: 'Narnia', level: 'entry' }).expect(400);
    const res = await agent.put('/api/profile').send({ skills: ['React', 'React', '<script>'], country: 'KE', level: 'mid' }).expect(200);
    expect(res.body.profile.skills).toEqual(['React']);
  });
});

describe('reading adverts', () => {
  const raw = (over: Partial<Raw>): Raw => ({ sourceId: '1', url: 'https://example.com', title: 'Developer', company: 'Fernway', html: 'Python', postedAt: new Date(), location: '', places: null, remote: true, ...over });
  it('turns feed HTML into text', () => {
    expect(plainText('<p>Python &amp; <b>SQL</b></p><ul><li>Git</li></ul>')).toBe('Python & SQL\nGit');
    expect(plainText('&lt;p&gt;Escaped&lt;/p&gt;')).toBe('Escaped');
    expect(plainText('a\0b')).toBe('ab');
    expect(plainText('worldâ\u0080\u0099s')).toBe('world’s');
  });
  it('works out the level', () => {
    expect(readLevel('Sr. Engineer', 'Entry-level')).toBe('senior');
    expect(readLevel('Engineering Intern')).toBe('entry');
    expect(readLevel('Engineer', 'Mid-level', '7+ years of professional software experience')).toBe('senior');
    expect(readLevel('Engineer', '', "2-4 years' experience")).toBe('mid');
    expect(readLevel('Engineer')).toBeNull();
  });
  it('skips other work, unsafe links and adverts with no skills', () => {
    expect(toListing('T', raw({}))).not.toBeNull();
    expect(toListing('T', raw({ title: 'Mechanical Engineer' }))).toBeNull();
    expect(toListing('T', raw({ url: 'javascript:alert(1)' }))).toBeNull();
    expect(toListing('T', raw({ html: 'A great team' }))).toBeNull();
  });
});
