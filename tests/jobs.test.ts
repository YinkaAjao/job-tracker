import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp, handleErrors } from '../server/app.ts';
import { howToApply, plainText, readable, salaryText, summarise } from '../server/advert.ts';
import { openDb, type Db } from '../server/db.ts';
import { testDb } from './db.ts';
import { boardNames, readBoardLink } from '../server/companies.ts';
import { readLevel, toListing, type Raw } from '../server/feeds.ts';
import { createRefresher } from '../server/refresh.ts';

const now = Math.floor(Date.now() / 1000);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const advert = (title: string, where: string[], text: string) => ({
  guid: `https://himalayas.app/${title}`, applicationLink: `https://himalayas.app/${title}?utm_source=api`, title, companyName: 'Fernway', description: `<p>${text}</p>`, pubDate: now, expiryDate: now + 86_400, locationRestrictions: where, seniority: ['Entry-level'], employmentType: 'Full Time', minSalary: 30000, maxSalary: 42000, currency: 'USD', salaryPeriod: 'annual',
});
const calls: string[] = [];
const notThere = (host: string): never => { throw new Error(`${host} answered 404`); };
/** Stands in for the job boards, so tests never touch the network. */
async function fakeBoards(url: string) {
  calls.push(url);
  if (url.includes('remoteok')) throw new Error('remoteok.com answered 503');
  if (url.includes('jobicy')) return { jobs: [] };
  if (url.includes('arbeitnow')) return { data: [{ slug: 'berlin', url: 'https://www.arbeitnow.com/berlin', title: 'Backend Developer', company_name: 'Quillstack', description: 'Python, Django, SQL', created_at: now, location: 'Berlin, Germany', remote: false, job_types: [] }] };
  // Quillstack advertises on a job board and has its own page. Fernway's name is used by someone else.
  const own = (id: number, title: string, where: string) => ({ id, absolute_url: `https://own.example/${id}`, title, location: { name: where }, content: 'Python, Django and SQL', first_published: daysAgo(3), departments: [] });
  if (/greenhouse.*\/quillstack\/jobs/.test(url)) return { jobs: [own(1, 'Backend Developer', 'Berlin, Germany'), own(2, 'Python Engineer', 'Remote, Worldwide'), own(3, 'Django Developer', 'Accra, Ghana')] };
  if (/greenhouse.*\/fernway\/jobs/.test(url)) return { jobs: [own(4, 'Forklift Driver', 'Worldwide')] };
  if (/greenhouse.*\/umoja-pay\/jobs/.test(url)) return { jobs: [own(5, 'Python Tutor', 'Kigali, Rwanda'), own(6, 'Django Tutor', 'Texas, United States')] };
  if (/greenhouse.*\/homebody\/jobs/.test(url)) return { jobs: [...['Austin, TX', 'Denver, CO', 'Remote - US'].map((where, i) => own(20 + i, 'Django Lead', where)), own(23, 'Python Lead', 'Remote')] };
  if (url.endsWith('/boards/homebody')) return { name: 'Homebody' };
  if (url.endsWith('/boards/umoja-pay')) return { name: 'Umoja Pay Ltd' };
  if (/brokenco/.test(url)) throw new Error('boards-api.greenhouse.io answered 500');
  if (url.includes('greenhouse')) {
    if (!url.includes('oneacrefund')) throw new Error('boards-api.greenhouse.io answered 404');
    return { jobs: [{ id: 7, absolute_url: 'https://oneacrefund.example/7', title: 'Warehouse Officer', location: { name: 'Kigali, Rwanda' }, content: '&lt;p&gt;Inventory management and logistics&lt;/p&gt;', first_published: daysAgo(200), departments: [], metadata: [{ name: 'Employment Type', value: 'Full-time' }, { name: 'Expected Manager', value: { name: null } }] },
      { id: 8, absolute_url: 'https://oneacrefund.example/8', title: 'Forgotten Officer', location: { name: 'Kigali, Rwanda' }, content: 'Excel', first_published: daysAgo(400), departments: [] }] };
  }
  if (/lever.*\/movedon/.test(url)) return [];
  if (/workable.*\/movedon/.test(url)) {
    const job = { shortcode: 'W1', url: 'https://apply.workable.com/j/W1', title: 'Data Clerk', published_on: daysAgo(2).slice(0, 10), employment_type: 'Full-time', telecommuting: true, description: '<p>Excel and data entry</p>' };
    return { name: 'Moved On', jobs: [{ ...job, country: 'Kenya' }, { ...job, country: 'Rwanda', city: 'Kigali' }] };
  }
  if (url.includes('workable')) notThere('apply.workable.com');
  if (url.includes('lever')) return url.includes('superside') ? [{ id: 'l', text: 'Brand Designer', hostedUrl: 'https://jobs.lever.co/superside/l', categories: { location: 'Global', allLocations: ['Global'], commitment: 'Contractor' }, createdAt: Date.now(), workplaceType: 'remote', description: '<p>Join us</p>', lists: [{ text: 'You have', content: '<li>Figma</li><li>Typography</li>' }], additional: '' }] : notThere('api.lever.co');
  if (url.includes('ashby') && !/idinsight|m-kopa|ozow/.test(url)) notThere('api.ashbyhq.com');
  if (url.includes('ashby')) return { jobs: [{ id: 'a', jobUrl: 'https://jobs.ashbyhq.com/a', title: 'Field Auditor', location: 'Nairobi', secondaryLocations: [], isRemote: false, employmentType: 'FullTime', publishedAt: new Date().toISOString(), descriptionHtml: '<p>Internal audits and Excel</p>' }] };
  if (url.includes('country=RW')) return { jobs: [advert('Junior Web Developer', ['Rwanda', 'Kenya'], 'React, Node.js, SQL and Docker')] };
  return { jobs: [advert('Software Engineer', [], 'React, Node.js, SQL and Git'), advert('Sales Manager', [], 'Negotiation, HubSpot and cold calling.</p><p>To apply, send your CV to jobs@example.com.')] };
}

let db: Db, app: Express, refresh: () => Promise<void>;
beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  db = await testDb();
  refresh = createRefresher(db, { get: fakeBoards, gap: 0 });
  app = createApp(db, { authLimit: 1000, get: fakeBoards });
  app.use(handleErrors);
});
afterAll(() => db.close());

let n = 0;
async function signedIn(profile: object | null = { skills: ['React', 'Node.js', 'PostgreSQL'], country: 'RW', level: 'entry', fields: ['software'] }) {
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
    await db.query("insert into feed_runs (feed, ok_at) values ('himalayas:RW', now() - interval '1 day')");
    expect((await agent.get('/api/matches')).body.collecting).toBe(true);
    await refresh();
    const here = (await agent.get('/api/matches')).body;
    expect(here.collecting).toBe(false);
    expect(here.jobs.map((j: { title: string }) => j.title)).toEqual(['Junior Web Developer', 'Software Engineer', 'Python Engineer']);
    expect(here.jobs[0]).toMatchObject({ score: 75, have: ['React', 'Node.js', 'SQL'], missing: ['Docker'], source: 'Himalayas' });
    const everywhere = (await agent.get('/api/matches?elsewhere=1')).body;
    expect(everywhere.total).toBe(4);
    expect(everywhere.gaps).toEqual(here.gaps);
  });

  it('shows other kinds of work, and searches', async () => {
    const agent = await signedIn();
    const titles = async (query: string) => (await agent.get(`/api/matches?${query}`).expect(200)).body.jobs.map((j: { title: string }) => j.title);
    expect(await titles('field=sales')).toEqual(['Sales Manager']);
    expect(await titles('field=all')).toHaveLength(6);
    expect(await titles('q=junior')).toEqual(['Junior Web Developer']);
    expect(await titles('field=all&q=hubspot')).toEqual(['Sales Manager']);
    expect(await titles('field=all&q=kigali')).toEqual(['Warehouse Officer']);
    await agent.get('/api/matches?field=nonsense').expect(400);
    await agent.get('/api/matches?where=moon').expect(400);
    expect(await titles('field=all&where=onsite')).toEqual(['Warehouse Officer']);
    expect(await titles('field=all&paid=1')).not.toContain('Warehouse Officer');
    expect(await titles('field=all&starter=1')).toEqual(['Junior Web Developer', 'Software Engineer']);
  });

  it('gives the full advert, the pay and how to apply', async () => {
    const agent = await signedIn();
    const [listed] = (await agent.get('/api/matches?field=sales')).body.jobs;
    expect(listed).toMatchObject({ salary: '$30,000–$42,000 a year', type: 'Full-time', field: 'sales' });
    expect(listed).not.toHaveProperty('description');
    // Himalayas' terms ask for their own link, unchanged.
    expect(listed.url).toBe('https://himalayas.app/Sales Manager?utm_source=api');
    const { job } = (await agent.get(`/api/jobs/${listed.id}`).expect(200)).body;
    expect(job).toMatchObject({ score: listed.score, description: expect.stringContaining('cold calling'), howToApply: ['To apply, send your CV to jobs@example.com.'] });
    await request(app).get(`/api/jobs/${listed.id}`).expect(401);
    await agent.get('/api/jobs/00000000-0000-4000-8000-000000000000').expect(404);
  });

  it('adds a job to the board as applied, and keeps its advert after it closes', async () => {
    const agent = await signedIn();
    const [job] = (await agent.get('/api/matches?field=sales')).body.jobs;
    await agent.post(`/api/jobs/${job.id}/save`).send({ stage: 'applied', appliedOn: '2026-12-16' }).expect(204);
    expect((await agent.get('/api/applications')).body.applications[0]).toMatchObject({ stage: 'applied', appliedOn: '2026-12-16', jobId: job.id });
    await db.query(`update jobs set expires_at = now() - interval '1 day' where id = $1`, [job.id]);
    await refresh();
    await agent.get(`/api/jobs/${job.id}`).expect(200);
    expect((await (await signedIn()).get('/api/matches?field=sales')).body.jobs).toEqual([]);
  });

  it('reads each board only once in six hours, and carries on when one is down', async () => {
    const before = calls.length;
    await refresh();
    expect(calls).toHaveLength(before);
    expect(await db.query("select error from feed_runs where feed = 'remoteok'")).toEqual([{ error: 'remoteok.com answered 503' }]);
  });

  it('includes on-site jobs from employers’ own pages, even after 90 days', async () => {
    const agent = await signedIn();
    const { jobs } = (await agent.get('/api/matches?field=admin')).body;
    expect(jobs).toEqual([expect.objectContaining({ title: 'Warehouse Officer', company: 'One Acre Fund', source: 'One Acre Fund’s careers page', access: 'open', remote: false, type: 'Full-time' })]);
    expect((await agent.get('/api/matches?field=finance')).body.jobs).toEqual([]);
    expect((await agent.get('/api/matches?field=finance&elsewhere=1')).body.jobs[0]).toMatchObject({ location: 'Nairobi', access: 'closed', type: 'Full-time' });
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

  it('reads Lever, and can show only jobs on the employer’s own site', async () => {
    const agent = await signedIn({ skills: ['Figma'], country: 'RW', level: 'entry', fields: [] });
    const { jobs } = (await agent.get('/api/matches?direct=1')).body;
    expect(jobs.map((j: { title: string }) => j.title)).toContain('Brand Designer');
    expect(jobs.every((j: { source: string }) => j.source.endsWith('careers page'))).toBe(true);
    expect(jobs.find((j: { title: string }) => j.title === 'Brand Designer')).toMatchObject({ have: ['Figma'], missing: ['Typography'], access: 'open', url: 'https://jobs.lever.co/superside/l' });
  });

  it('leaves out adverts over a year old, and can show only new ones', async () => {
    const agent = await signedIn({ skills: ['Excel'], country: 'RW', level: 'entry', fields: [] });
    const titles = async (query = '') => (await agent.get(`/api/matches${query}`)).body.jobs.map((j: { title: string }) => j.title);
    expect(await titles()).toContain('Warehouse Officer');
    expect(await db.query("select 1 from jobs where title = 'Forgotten Officer'")).toEqual([]);
    const recent = await titles('?posted=30');
    expect(recent).toContain('Brand Designer');
    expect(recent).not.toContain('Warehouse Officer');
    await agent.get('/api/matches?posted=5000').expect(400);
    // One stored before this rule, or that has aged since it was collected.
    const [{ id }] = await db.query<{ id: string }>("select id from jobs where title = 'Warehouse Officer'") as [{ id: string }];
    await db.query("update jobs set posted_at = now() - interval '13 months' where id = $1", [id]);
    expect(await titles()).not.toContain('Warehouse Officer');
    await db.query("update jobs set posted_at = now() - interval '200 days' where id = $1", [id]);
  });

  it('hides and saves every copy of a job', async () => {
    const copy = async (id: string) => db.query("insert into jobs (source, source_id, url, title, company, field, summary, level, kind, places, location, remote, skills, posted_at) select 'Jobicy', $2, url, title || ' (Remote)', company, field, summary, level, kind, places, location, remote, skills, posted_at from jobs where id = $1", [id, `copy-${id}`]);
    const me = await signedIn(), list = async () => (await me.get('/api/matches')).body.jobs as { id: string; title: string }[];
    const [first, second] = await list();
    await copy(first!.id); await copy(second!.id);
    const before = await list();
    await me.post(`/api/jobs/${before[0]!.id}/hide`).expect(204);
    expect(await list()).toHaveLength(before.length - 1);
    await me.post(`/api/jobs/${before[1]!.id}/save`).send({ stage: 'saved', appliedOn: null }).expect(204);
    expect(await list()).toHaveLength(before.length - 2);
    await db.query("delete from jobs where source_id like 'copy-%' and not exists (select 1 from applications a where a.job_id = jobs.id)");
  });
  it('hides a job for one person only, and can undo it', async () => {
    const [me, other] = [await signedIn(), await signedIn()];
    const { jobs, total } = (await me.get('/api/matches')).body;
    await me.post(`/api/jobs/${jobs[0].id}/hide`).expect(204);
    expect((await me.get('/api/matches')).body.total).toBe(total - 1);
    expect((await other.get('/api/matches')).body).toMatchObject({ total, hidden: 0 });
    expect((await me.get('/api/matches')).body.hidden).toBe(1);
    expect((await me.get('/api/hidden')).body.jobs).toEqual([{ id: jobs[0].id, title: jobs[0].title, company: jobs[0].company }]);
    expect((await other.get('/api/hidden')).body.jobs).toEqual([]);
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

describe('pasted adverts', () => {
  const advert = { title: 'Junior Accountant', company: 'Umoja Pay', location: 'Kigali, Rwanda', link: '', closesOn: '2099-01-31', text: 'WE ARE HIRING\nRequirements:\n- QuickBooks and bookkeeping\n- React is a bonus\nFor questions or to send documents: jobs@umoja.example <script>alert(1)</script>' };
  it('scores one, shows it whatever kind of work it is, and finds the email', async () => {
    const agent = await signedIn();
    const { job } = (await agent.post('/api/jobs').send(advert).expect(201)).body;
    expect(job).toMatchObject({ source: 'Pasted', field: 'finance', access: 'open', closesAt: '2099-01-31', emails: ['jobs@umoja.example'], have: ['React'] });
    expect(job.description).toContain('# Requirements\n• QuickBooks and bookkeeping');
    const ids = async (query = '') => (await agent.get(`/api/matches${query}`)).body.jobs.map((j: { id: string }) => j.id);
    expect(await ids()).toContain(job.id);
    expect(await ids('?field=finance')).toEqual([job.id]);
    expect(await ids('?field=sales')).not.toContain(job.id);
    await refresh();
    await agent.post(`/api/jobs/${job.id}/save`).send({ stage: 'applied', appliedOn: '2026-12-16' }).expect(204);
    expect((await agent.get('/api/applications')).body.applications[0]).toMatchObject({ role: 'Junior Accountant', stage: 'applied', link: '' });
  });
  it('keeps the closing date whatever time zone the database is in', async () => {
    const agent = await signedIn();
    for (const zone of ['Africa/Kigali', 'America/New_York', 'UTC']) {
      await db.query(`set time zone '${zone}'`);
      expect((await agent.post('/api/jobs').send(advert).expect(201)).body.job.closesAt).toBe('2099-01-31');
    }
  });
  it('warns about one that asks for money', async () => {
    const agent = await signedIn();
    const { job } = (await agent.post('/api/jobs').send({ ...advert, text: `${advert.text}\nApplicants must pay a registration fee of 5,000 RWF.` }).expect(201)).body;
    expect(job.moneyRequest).toBe('Applicants must pay a registration fee of 5,000 RWF.');
    const listed = (await agent.get('/api/matches')).body.jobs.find((j: { id: string }) => j.id === job.id);
    expect(listed.warnings.map((w: { kind: string }) => w.kind)).toContain('money');
  });
  it('is private to the person who pasted it', async () => {
    const [me, other] = [await signedIn(), await signedIn()];
    const { job } = (await me.post('/api/jobs').send(advert).expect(201)).body;
    expect((await other.get('/api/matches?field=all&elsewhere=1')).body.jobs.map((j: { id: string }) => j.id)).not.toContain(job.id);
    await other.get(`/api/jobs/${job.id}`).expect(404);
    await other.post(`/api/jobs/${job.id}/save`).expect(404);
    await other.post(`/api/jobs/${job.id}/hide`).expect(204);
    expect(await db.query('select 1 from hidden_jobs where job_id = $1', [job.id])).toEqual([]);
  });
  it('rejects unsafe links, tiny adverts and people without a profile', async () => {
    const agent = await signedIn();
    await agent.post('/api/jobs').send({ ...advert, link: 'javascript:alert(1)' }).expect(400);
    await agent.post('/api/jobs').send({ ...advert, text: 'Hiring' }).expect(400);
    await (await signedIn(null)).post('/api/jobs').send(advert).expect(409);
  });
});

describe('updating an older database', () => {
  it('reads the boards again, once, to fill in the adverts', { timeout: 30_000 }, async () => {
    const dir = await mkdtemp(join(tmpdir(), 'akazifit-'));
    const run = "insert into feed_runs (feed, ok_at) values ('jobicy', now())";
    let old = await openDb({ dir });
    await old.query('alter table jobs drop column description, drop column field, drop column type, drop column salary, drop column summary');
    await old.query('alter table profiles drop column fields');
    await old.query("insert into users (email) values ('old@example.com')");
    await old.query("insert into profiles (user_id, skills, country, level) select id, '{React}', 'RW', 'entry' from users");
    await old.query(run);
    await old.close();
    old = await openDb({ dir });
    expect(await old.query('select 1 from feed_runs')).toEqual([]);
    expect(await old.query('select skills, fields from profiles')).toEqual([{ skills: ['React'], fields: ['software', 'data'] }]);
    await old.query(run);
    await old.close();
    old = await openDb({ dir });
    expect(await old.query('select 1 from feed_runs')).toHaveLength(1);
    await old.close();
    await rm(dir, { recursive: true, force: true });
  });
});

it('lets an older database record no reply, and checks its adverts again without hiding them', { timeout: 30_000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'akazifit-'));
  let old = await openDb({ dir });
  await old.query('alter table jobs drop column years, drop column asks_money');
  await old.query('alter table applications drop column followed_up_on, drop constraint applications_stage_known');
  await old.query("alter table applications add constraint applications_stage_check check (stage in ('saved','applied','interview','offer','rejected'))");
  await old.query("insert into feed_runs (feed, ok_at) values ('jobicy', now())");
  await old.query("insert into users (email) values ('old@example.com')");
  await old.query("insert into applications (user_id, company, role, stage) select id, 'A', 'B', 'applied' from users");
  await old.close();
  old = await openDb({ dir });
  expect(await old.query('select feed, ok_at from feed_runs')).toEqual([{ feed: 'jobicy', ok_at: null }]);
  await old.query("update applications set stage = 'no_reply'");
  await expect(old.query("update applications set stage = 'hired'")).rejects.toThrow();
  await old.close();
  await rm(dir, { recursive: true, force: true });
});

describe('reading adverts', () => {
  const raw = (over: Partial<Raw>): Raw => ({ sourceId: '1', url: 'https://example.com', title: 'Developer', company: 'Fernway', html: 'Python', postedAt: new Date(), location: '', places: null, remote: true, ...over });
  it('turns feed HTML into text', () => {
    expect(plainText('<p>Python &amp; <b>SQL</b></p><ul><li>Git</li></ul>')).toBe('Python & SQL\nGit');
    expect(plainText('&lt;p&gt;Escaped&lt;/p&gt;')).toBe('Escaped');
    expect(plainText('a\0b')).toBe('ab');
    expect(plainText('worldâ\u0080\u0099s')).toBe('world’s');
  });
  it('keeps headings and lists, but no tags', () => {
    expect(readable('<h2>The role</h2><p>Sell things.</p><p><strong>You have:</strong></p><ul><li><p>Grit</p></li><li>Excel</li></ul><script>alert(1)</script>')).toBe('# The role\nSell things.\n# You have\n• Grit\n• Excel');
  });
  it('writes pay plainly, or leaves it out', () => {
    expect(salaryText(140611, 165425, 'USD', 'yearly')).toBe('$140,611–$165,425 a year');
    expect(salaryText(null, 25, 'EUR', 'hourly')).toBe('Up to €25 an hour');
    expect([salaryText(0, 0, 'USD', 'yearly'), salaryText(1, 2, 'nonsense', 'yearly'), salaryText(1, 2, 'USD', undefined)]).toEqual(['', '', '']);
  });
  it('finds what the advert says about applying', () => {
    expect(howToApply('# How to apply\nWe like apps. Please send your CV and a cover letter to a@example.com. Good luck!\n• Mention the word TULIP when applying.')).toEqual(['Please send your CV and a cover letter to a@example.com.', 'Mention the word TULIP when applying.']);
    expect(howToApply('We ship software.')).toEqual([]);
  });
  it('sums up the role rather than the company', () => {
    expect(summarise('', 'Fernway was founded in 2010 and has offices in eleven countries around the world.\nAs a bookkeeper you will look after the accounts of forty small businesses.')).toMatch(/^As a bookkeeper/);
  });
  it('works out the level', () => {
    expect(readLevel('Account Manager', 'Entry-level')).toBe('entry');
    expect(readLevel('Engineering Manager')).toBe('senior');
    expect(readLevel('Staff Accountant', 'Mid-level')).toBe('mid');
    expect(readLevel('Sr. Engineer', 'Entry-level')).toBe('senior');
    expect(readLevel('Engineering Intern')).toBe('entry');
    expect(readLevel('Engineer', 'Mid-level', '7+ years of professional software experience')).toBe('senior');
    expect(readLevel('Engineer', '', "2-4 years' experience")).toBe('mid');
    expect(readLevel('Engineer')).toBeNull();
  });
  it('skips things that aren’t jobs, unsafe links and adverts with no skills', () => {
    expect(toListing('T', raw({}))).not.toBeNull();
    expect(toListing('T', raw({ title: 'Start your own finance desk' }))).toBeNull();
    expect(toListing('T', raw({ url: 'javascript:alert(1)' }))).toBeNull();
    expect(toListing('T', raw({ html: 'A great team' }))).toBeNull();
  });
});

describe('AI-training tasks', () => {
  const field = (company: string, html: string) => toListing('Himalayas', { sourceId: '1', url: 'https://x.example', title: 'Accountant', company, html, postedAt: new Date(), location: '', places: ['*'], remote: true })!.field;
  it('are kept apart from real vacancies', () => {
    expect(field('Mercor', 'Accounting and Excel')).toBe('labelling');
    expect(field('micro1', 'Use your accounting skills to help train next-generation AI systems')).toBe('labelling');
    expect(field('micro1', 'Accounting and Excel for our finance team')).toBe('finance');
    expect(field('Mercorama', 'Accounting and Excel')).toBe('finance');
  });
});

describe('employers’ own pages', () => {
  const names = async () => (await db.query<{ name: string }>('select name from employers where not listed')).map((e) => e.name);
  it('are found from the job boards, but only when a vacancy matches', async () => {
    expect(await names()).toContain('Quillstack');
    expect(await names()).not.toContain('Fernway');
    expect(calls.filter((url) => url.includes('workable'))).toEqual([]);
    const titles = (await db.query<{ title: string }>("select title from jobs where source = 'Quillstack’s careers page' order by 1")).map((j) => j.title);
    expect(titles).toEqual(['Python Engineer']);
  });
  it('are read again when someone joins from a new country', async () => {
    await signedIn({ skills: ['Python'], country: 'GH', level: 'entry', fields: [] });
    await refresh();
    expect(await db.query("select 1 from jobs where source = 'Quillstack’s careers page' and title = 'Django Developer'")).toHaveLength(1);
  });
  it('can be added by anyone, for everyone', async () => {
    const [me, other] = [await signedIn(), await signedIn()];
    expect((await me.post('/api/companies').send({ company: 'Umoja Pay' }).expect(200)).body).toEqual({ name: 'Umoja Pay Ltd', total: 2, open: 1, page: 'https://job-boards.greenhouse.io/umoja-pay' });
    expect((await other.get('/api/matches?q=umoja+pay+ltd&field=all')).body.jobs.map((j: { title: string }) => j.title)).toEqual(['Python Tutor']);
    expect((await other.post('/api/companies').send({ company: 'https://boards.greenhouse.io/umoja-pay/jobs/5' }).expect(200)).body.name).toBe('Umoja Pay Ltd');
    expect((await names()).filter((n) => n === 'Umoja Pay Ltd')).toHaveLength(1);
  });
  it('skip an empty page, and count a job in several places once', async () => {
    const agent = await signedIn();
    expect((await agent.post('/api/companies').send({ company: 'MovedOn' }).expect(200)).body).toEqual({ name: 'Moved On', total: 1, open: 1, page: 'https://apply.workable.com/movedon/' });
    expect(await db.query("select places, location from jobs where source = 'Moved On’s careers page'")).toEqual([{ places: ['KE', 'RW'], location: 'Kenya, Kigali, Rwanda' }]);
  });
  it('treats “Remote” as the only country a company hires in', async () => {
    expect((await (await signedIn()).post('/api/companies').send({ company: 'Homebody' }).expect(200)).body).toMatchObject({ total: 4, open: 0 });
  });
  it('say so when a company can’t be read, and never open other sites', async () => {
    const agent = await signedIn();
    await agent.post('/api/companies').send({ company: 'Nobody Here' }).expect(404);
    const before = calls.length;
    await agent.post('/api/companies').send({ company: 'http://169.254.169.254/latest' }).expect(404);
    expect(calls).toHaveLength(before);
    await agent.post('/api/companies').send({ company: 'BrokenCo' }).expect(502);
    await agent.post('/api/companies').send({ company: '' }).expect(400);
    await request(app).post('/api/companies').send({ company: 'Quillstack' }).expect(401);
    await (await signedIn(null)).post('/api/companies').send({ company: 'Quillstack' }).expect(409);
  });
  it('are recognised from names and links', () => {
    expect(boardNames('One Acre Fund, Inc.')).toEqual(['oneacrefund', 'one-acre-fund']);
    expect(boardNames('株式会社')).toEqual([]);
    expect(readBoardLink('https://boards.greenhouse.io/embed/job_board?for=acme&b=1')).toEqual({ on: 'greenhouse', board: 'acme' });
    expect(readBoardLink('https://job-boards.eu.greenhouse.io/acme/jobs/1')).toEqual({ on: 'greenhouse', board: 'acme' });
    expect(readBoardLink('jobs.ashbyhq.com/Acme-Co/123')).toEqual({ on: 'ashby', board: 'acme-co' });
    expect(readBoardLink('https://jobs.lever.co/acme')).toEqual({ on: 'lever', board: 'acme' });
    expect(readBoardLink('https://apply.workable.com/acme/j/ABC/')).toEqual({ on: 'workable', board: 'acme' });
    expect(readBoardLink('https://apply.workable.com/j/ABC')).toBeNull();
    expect(readBoardLink('https://acme.example/careers')).toBeNull();
  });
});
