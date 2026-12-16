import { createHash, randomBytes } from 'node:crypto';
import { Router, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { startSession } from './auth.ts';
import type { Db } from './db.ts';

export interface GoogleConfig { clientId: string; clientSecret: string; appUrl: string }

const COOKIE = 'google';
const PATH = '/api/auth/google';
const random = () => randomBytes(32).toString('base64url');
const claims = z.object({ iss: z.enum(['https://accounts.google.com', 'accounts.google.com']), aud: z.string(), exp: z.number(), nonce: z.string(), sub: z.string().min(1), email: z.email().toLowerCase(), email_verified: z.literal(true) });

/** "Sign in with Google": the OAuth code flow with PKCE, so no token ever passes through the browser. */
export function googleRoutes(db: Db, config: GoogleConfig, { secure, limit, fetcher = fetch }: { secure: boolean; limit: RequestHandler; fetcher?: typeof fetch }) {
  const router = Router();
  const redirectUri = `${config.appUrl.replace(/\/$/, '')}${PATH}/callback`;
  // Lax, because the browser comes back here from Google's site.
  const cookie = { httpOnly: true, sameSite: 'lax' as const, secure, path: PATH };

  router.get('/', limit, (_req, res) => {
    const [state, nonce, verifier] = [random(), random(), random()];
    res.cookie(COOKIE, [state, nonce, verifier].join('.'), { ...cookie, maxAge: 10 * 60_000 });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: config.clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'openid email', state, nonce,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', prompt: 'select_account',
    })}`);
  });

  async function signIn(req: Request, res: Response): Promise<string> {
    const [state, nonce, verifier] = (req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '').split('.');
    res.clearCookie(COOKIE, cookie);
    if (req.query.error === 'access_denied') return '/';
    const { code, state: returned } = z.object({ code: z.string().min(1), state: z.string().min(1) }).parse(req.query);
    if (!state || !nonce || !verifier || returned !== state) throw new Error('the sign-in did not start in this browser, or took too long');

    const answer = await fetcher('https://oauth2.googleapis.com/token', {
      method: 'POST', signal: AbortSignal.timeout(15_000),
      body: new URLSearchParams({ code, client_id: config.clientId, client_secret: config.clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier }),
    });
    if (!answer.ok) throw new Error(`Google answered ${answer.status}`);
    const { id_token } = z.object({ id_token: z.string() }).parse(await answer.json());
    // This came straight from Google over HTTPS, so its signature needs no separate check (OpenID Connect Core, 3.1.3.7).
    const who = claims.parse(JSON.parse(Buffer.from(id_token.split('.')[1] ?? '', 'base64url').toString()));
    if (who.aud !== config.clientId || who.nonce !== nonce || who.exp * 1000 < Date.now()) throw new Error('the sign-in was meant for something else');

    const [known] = await db.query<{ id: string }>('select id from users where google_id = $1', [who.sub]);
    if (known) { await startSession(db, res, known.id, secure); return '/'; }
    // We never checked who owns the email on a password account, but Google has. Whoever set that password can no longer use it.
    const [linked] = await db.query<{ id: string; had_password: boolean }>(
      `with old as (select id, password_hash from users where email = $2 and google_id is null for update)
       update users u set google_id = $1, password_hash = null from old where u.id = old.id returning u.id, old.password_hash is not null as had_password`, [who.sub, who.email]);
    if (linked) await db.query('delete from sessions where user_id = $1', [linked.id]);
    const [user] = linked ? [linked] : await db.query<{ id: string }>('insert into users (email, google_id) values ($1, $2) returning id', [who.email, who.sub]);
    await startSession(db, res, user!.id, secure);
    return linked?.had_password ? '/?signin=linked' : '/';
  }

  router.get('/callback', limit, async (req, res) => {
    try { res.redirect(await signIn(req, res)); } catch (e) {
      console.error('Google sign-in failed:', e instanceof z.ZodError ? z.prettifyError(e) : (e as Error).message);
      res.redirect('/?signin=failed');
    }
  });
  return router;
}
