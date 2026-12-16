import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, handleErrors } from '../server/app.ts';
import type { Db } from '../server/db.ts';
import { testDb } from './db.ts';

const config = { clientId: 'our-app', clientSecret: 'a-secret', appUrl: 'https://akazifit.example' };
let db: Db, app: Express;
/** What our stand-in for Google says about the person. The nonce is filled in from the request. */
let person: Record<string, unknown>;
let sent: URLSearchParams | undefined;
let nonce = '';

const fetcher = (async (_url: string, init: RequestInit) => {
  sent = init.body as URLSearchParams;
  const claims = { iss: 'https://accounts.google.com', aud: config.clientId, exp: Date.now() / 1000 + 600, nonce, email_verified: true, ...person };
  return Response.json({ id_token: `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s` });
}) as unknown as typeof fetch;

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  db = await testDb();
  app = createApp(db, { authLimit: 1000, google: config, fetcher });
  app.use(handleErrors);
});
beforeEach(() => { person = {}; sent = undefined; });
afterAll(() => db.close());

/** Goes to Google and back in one browser. */
async function signIn(agent = request.agent(app), change: { state?: string } = {}) {
  const start = await agent.get('/api/auth/google').expect(302);
  const to = new URL(start.headers.location!);
  nonce = to.searchParams.get('nonce')!;
  const back = await agent.get('/api/auth/google/callback').query({ code: 'abc', state: change.state ?? to.searchParams.get('state') }).expect(302);
  return { agent, to, location: back.headers.location, me: (await agent.get('/api/me')).body.user };
}

describe('signing in with Google', () => {
  it('is only offered when it has been set up', async () => {
    expect((await request(app).get('/api/me')).body.google).toBe(true);
    const without = createApp(db);
    expect((await request(without).get('/api/me')).body.google).toBe(false);
    await request(without).get('/api/auth/google').expect(401);
  });

  it('creates an account, then finds it again even if the email changes', async () => {
    person = { sub: 'g1', email: 'New@Example.com' };
    const first = await signIn();
    expect(first.to.origin + first.to.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(first.to.searchParams.get('redirect_uri')).toBe('https://akazifit.example/api/auth/google/callback');
    expect(first.to.search).not.toContain('a-secret');
    expect(sent!.get('code_verifier')).toBeTruthy();
    expect(first).toMatchObject({ location: '/', me: { email: 'new@example.com' } });
    person = { sub: 'g1', email: 'changed@example.com' };
    expect((await signIn()).me.id).toBe(first.me.id);
  });

  it('takes over a password account with the same email, and shuts out whoever set the password', async () => {
    const before = request.agent(app);
    const { body } = await before.post('/api/signup').send({ email: 'shared@example.com', password: 'correct horse' }).expect(201);
    person = { sub: 'g2', email: 'shared@example.com' };
    expect(await signIn()).toMatchObject({ location: '/?signin=linked', me: { id: body.user.id } });
    expect((await before.get('/api/me')).body.user).toBeNull();
    await request(app).post('/api/login').send({ email: 'shared@example.com', password: 'correct horse' }).expect(401);
  });

  it.each([
    ['an unverified email', { email_verified: false }], ['a token for another app', { aud: 'someone-else' }], ['another issuer', { iss: 'https://evil.example' }],
    ['an old token', { exp: 1 }], ['a token from another sign-in', { nonce: 'other' }],
  ])('refuses %s', async (_name, over) => {
    person = { sub: 'g3', email: 'refused@example.com', ...over };
    expect(await signIn()).toMatchObject({ location: '/?signin=failed', me: null });
    expect(await db.query("select 1 from users where email = 'refused@example.com'")).toEqual([]);
  });

  it('refuses an answer that did not start in this browser', async () => {
    person = { sub: 'g4', email: 'forged@example.com' };
    expect(await signIn(request.agent(app), { state: 'guess' })).toMatchObject({ location: '/?signin=failed', me: null });
    await request(app).get('/api/auth/google/callback?code=abc&state=abc').expect('Location', '/?signin=failed');
    expect(sent).toBeUndefined();
  });

  it('goes quietly back to the start if they change their mind', async () => {
    await request(app).get('/api/auth/google/callback?error=access_denied').expect('Location', '/');
  });
});
