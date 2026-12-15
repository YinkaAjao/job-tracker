import { mkdirSync } from 'node:fs';

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

const SCHEMA = `
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  password_hash text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  company text not null,
  role text not null,
  kind text not null default 'job',
  location text not null default '',
  link text not null default '',
  notes text not null default '',
  stage text not null default 'saved' check (stage in ('saved','applied','interview','offer','rejected')),
  applied_on date,
  follow_up_on date,
  follow_up_note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists applications_user on applications(user_id);
create table if not exists stage_events (
  id bigint generated always as identity primary key,
  application_id uuid not null references applications(id) on delete cascade,
  stage text not null,
  at timestamptz not null default now()
);
create index if not exists stage_events_application on stage_events(application_id);
`;

/** Real Postgres when a URL is given; otherwise embedded Postgres, on disk or in memory. */
export async function openDb(options: { url?: string; dir?: string } = {}): Promise<Db> {
  if (options.url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: options.url });
    await pool.query(SCHEMA);
    return {
      query: async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params)).rows as T[],
      close: () => pool.end(),
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  if (options.dir) mkdirSync(options.dir, { recursive: true });
  const lite = await PGlite.create(options.dir);
  await lite.exec(SCHEMA);
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await lite.query<T>(sql, params)).rows,
    close: () => lite.close(),
  };
}
