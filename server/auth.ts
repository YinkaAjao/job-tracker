import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { NextFunction, Request, Response } from 'express';
import type { User } from '../shared/types.ts';
import type { Db } from './db.ts';

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
const COOKIE = 'session';
const DAY = 86_400_000;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt, 64)).toString('hex')}`;
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [salt = '', hash = ''] = stored.split(':');
  const expected = Buffer.from(hash, 'hex');
  const actual = await derive(password, Buffer.from(salt, 'hex'), 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Only the hash is stored, so a leaked database can't be used to sign in.
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const readToken = (req: Request) =>
  req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

const cookieOptions = (secure: boolean) => ({ httpOnly: true, sameSite: 'lax' as const, secure, path: '/' });

export async function startSession(db: Db, res: Response, userId: string, secure: boolean, days = 30) {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + days * DAY);
  await db.query('delete from sessions where expires_at < now()');
  await db.query('insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)', [hashToken(token), userId, expires.toISOString()]);
  res.cookie(COOKIE, token, { ...cookieOptions(secure), expires });
}

export async function endSession(db: Db, req: Request, res: Response, secure: boolean) {
  const token = readToken(req);
  if (token) await db.query('delete from sessions where token_hash = $1', [hashToken(token)]);
  res.clearCookie(COOKIE, cookieOptions(secure));
}

export async function currentUser(db: Db, req: Request): Promise<User | null> {
  const token = readToken(req);
  if (!token) return null;
  const [user] = await db.query<User>(
    `select u.id, u.email, u.is_demo as "isDemo" from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`, [hashToken(token)]);
  return user ?? null;
}

export const requireUser = (db: Db) => async (req: Request, res: Response, next: NextFunction) => {
  const user = await currentUser(db, req);
  if (!user) { res.status(401).json({ error: 'Please sign in.' }); return; }
  res.locals.user = user;
  next();
};
