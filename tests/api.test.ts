import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, handleErrors } from '../server/app.ts';
import type { Db } from '../server/db.ts';
import { testDb } from './db.ts';

let db: Db;
let app: Express;
beforeAll(async () => { db = await testDb(); app = createApp(db, { authLimit: 1000 }); app.use(handleErrors); });
afterAll(() => db.close());

let n = 0;
async function signedIn() {
  const agent = request.agent(app);
  await agent.post('/api/signup').send({ email: `user${++n}@example.com`, password: 'correct horse' }).expect(201);
  return agent;
}

describe('accounts', () => {
  it('signs up, signs out and signs back in', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/signup').send({ email: ' Ada@Example.com ', password: 'correct horse' }).expect(201);
    expect(res.body.user.email).toBe('ada@example.com');
    expect(res.headers['set-cookie']![0]).toMatch(/HttpOnly/);
    await agent.post('/api/logout').expect(204);
    expect((await agent.get('/api/me')).body.user).toBeNull();
    await agent.post('/api/login').send({ email: 'ada@example.com', password: 'correct horse' }).expect(200);
    expect((await agent.get('/api/me')).body.user.email).toBe('ada@example.com');
  });
  it('gives the same answer for a wrong password and an unknown email', async () => {
    await signedIn();
    const wrong = await request(app).post('/api/login').send({ email: `user${n}@example.com`, password: 'nope' }).expect(401);
    const unknown = await request(app).post('/api/login').send({ email: 'nobody@example.com', password: 'nope' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });
  it('rejects duplicates, bad emails and short passwords', async () => {
    await signedIn();
    await request(app).post('/api/signup').send({ email: `user${n}@example.com`, password: 'correct horse' }).expect(409);
    await request(app).post('/api/signup').send({ email: 'not-an-email', password: 'correct horse' }).expect(400);
    await request(app).post('/api/signup').send({ email: 'ok@example.com', password: 'short' }).expect(400);
  });
  it('stores neither the password nor the session token', async () => {
    const res = await request(app).post('/api/signup').send({ email: 'secret@example.com', password: 'correct horse' });
    const token = /session=([^;]+)/.exec(res.headers['set-cookie']![0]!)![1];
    const stored = JSON.stringify([await db.query('select * from users'), await db.query('select * from sessions')]);
    expect(stored).not.toContain('correct horse');
    expect(stored).not.toContain(token);
  });
  it('limits repeated attempts', async () => {
    const limited = createApp(db, { authLimit: 2 });
    limited.use(handleErrors);
    for (let i = 0; i < 2; i++) await request(limited).post('/api/login').send({ email: 'x@example.com', password: 'x' }).expect(401);
    await request(limited).post('/api/login').send({ email: 'x@example.com', password: 'x' }).expect(429);
  });
});

describe('applications', () => {
  it('needs a signed-in user', async () => { await request(app).get('/api/applications').expect(401); });

  it('creates, edits, lists and deletes', async () => {
    const agent = await signedIn();
    const { body } = await agent.post('/api/applications').send({ company: 'Fernway', role: 'Engineer', followUpOn: '2027-01-05' }).expect(201);
    expect(body.application).toMatchObject({ company: 'Fernway', stage: 'saved', followUpOn: '2027-01-05', appliedOn: null, lastActiveStage: 'saved' });
    const edited = await agent.patch(`/api/applications/${body.application.id}`).send({ notes: 'Spoke to Ama', followUpOn: null }).expect(200);
    expect(edited.body.application).toMatchObject({ company: 'Fernway', notes: 'Spoke to Ama', followUpOn: null });
    expect((await agent.get('/api/applications')).body.applications).toHaveLength(1);
    await agent.delete(`/api/applications/${body.application.id}`).expect(204);
    expect((await agent.get('/api/applications')).body.applications).toHaveLength(0);
  });

  it('remembers how far a rejected application got', async () => {
    const agent = await signedIn();
    const { id } = (await agent.post('/api/applications').send({ company: 'A', role: 'B', stage: 'applied' })).body.application;
    await agent.patch(`/api/applications/${id}`).send({ stage: 'interview' });
    await agent.patch(`/api/applications/${id}`).send({ stage: 'interview' });
    const res = await agent.patch(`/api/applications/${id}`).send({ stage: 'rejected' });
    expect(res.body.application).toMatchObject({ stage: 'rejected', lastActiveStage: 'interview' });
    expect(await db.query('select stage from stage_events where application_id = $1', [id])).toHaveLength(3);
  });

  it('closes an application nobody replied to, and remembers the follow-up', async () => {
    const agent = await signedIn();
    const { id } = (await agent.post('/api/applications').send({ company: 'A', role: 'B', stage: 'applied' })).body.application;
    await agent.patch(`/api/applications/${id}`).send({ followedUpOn: '2026-12-16' }).expect(200);
    const res = await agent.patch(`/api/applications/${id}`).send({ stage: 'no_reply' }).expect(200);
    expect(res.body.application).toMatchObject({ stage: 'no_reply', lastActiveStage: 'applied', followedUpOn: '2026-12-16' });
  });

  it("hides one user's applications from another", async () => {
    const [owner, other] = [await signedIn(), await signedIn()];
    const { id } = (await owner.post('/api/applications').send({ company: 'A', role: 'B' })).body.application;
    expect((await other.get('/api/applications')).body.applications).toEqual([]);
    await other.patch(`/api/applications/${id}`).send({ company: 'Hacked' }).expect(404);
    await other.delete(`/api/applications/${id}`).expect(404);
    expect((await owner.get('/api/applications')).body.applications[0].company).toBe('A');
  });

  it('rejects bad input', async () => {
    const agent = await signedIn();
    const bad = (extra: object) => agent.post('/api/applications').send({ company: 'A', role: 'B', ...extra }).expect(400);
    await bad({ company: '  ' });
    await bad({ link: 'javascript:alert(1)' });
    await bad({ stage: 'hired' });
    await bad({ followUpOn: '2027-02-30' });
    await agent.patch('/api/applications/not-an-id').send({ role: 'C' }).expect(404);
    await agent.post('/api/applications').set('Content-Type', 'application/json').send('{oops').expect(400);
  });
});

it('gives each demo visitor a separate sample account', async () => {
  const [a, b] = [request.agent(app), request.agent(app)];
  await a.post('/api/demo').expect(201);
  await b.post('/api/demo').expect(201);
  const list = (await a.get('/api/applications')).body.applications;
  expect(list.length).toBeGreaterThan(5);
  await a.delete(`/api/applications/${list[0].id}`).expect(204);
  expect((await b.get('/api/applications')).body.applications).toHaveLength(list.length);
});
