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
  stage text not null default 'saved',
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
create table if not exists profiles (
  user_id uuid primary key references users(id) on delete cascade,
  skills text[] not null,
  country text not null,
  level text not null check (level in ('entry','mid','senior'))
);
create table if not exists jobs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  source_id text not null,
  url text not null,
  title text not null,
  company text not null,
  level text,
  kind text not null,
  places text[],
  location text not null,
  remote boolean not null,
  skills text[] not null,
  choices jsonb not null default '[]',
  posted_at timestamptz not null,
  expires_at timestamptz,
  seen_at timestamptz not null default now(),
  unique (source, source_id)
);
create table if not exists hidden_jobs (
  user_id uuid not null references users(id) on delete cascade,
  job_id uuid not null references jobs(id) on delete cascade,
  primary key (user_id, job_id)
);
create table if not exists feed_runs (
  feed text primary key,
  ok_at timestamptz,
  tried_at timestamptz not null default now(),
  error text
);
-- Companies whose own job pages we read: ours, ones the app found, and ones people added.
create table if not exists employers (
  system text not null,
  board text not null,
  name text not null,
  listed boolean not null default false,
  read_at timestamptz,
  kept integer not null default 0,
  countries text[] not null default '{}',
  primary key (system, board)
);
create table if not exists company_checks (
  company text primary key,
  checked_at timestamptz not null default now()
);
do $$ begin
  -- Jobs stored before adverts were kept have no description, so read every board again.
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'jobs' and column_name = 'description') then delete from feed_runs; end if;
  -- Likewise for the checks on each advert, but the jobs already stored can be shown meanwhile.
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'jobs' and column_name = 'asks_money')
    -- And for the links people apply through, which were corrected when Google sign-in was added.
    or not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'users' and column_name = 'google_id') then update feed_runs set ok_at = null, error = null; end if;
  -- Older databases don't allow "no_reply".
  alter table applications drop constraint if exists applications_stage_check;
  if not exists (select 1 from pg_constraint where conname = 'applications_stage_known' and conrelid = 'applications'::regclass) then
    alter table applications add constraint applications_stage_known check (stage in ('saved','applied','interview','offer','rejected','no_reply'));
  end if;
end $$;
alter table jobs add column if not exists field text not null default 'software';
alter table jobs add column if not exists type text not null default '';
alter table jobs add column if not exists salary text not null default '';
alter table jobs add column if not exists summary text not null default '';
alter table jobs add column if not exists description text not null default '';
alter table jobs add column if not exists years smallint;
alter table jobs add column if not exists asks_money boolean not null default false;
-- Set on adverts someone pasted in: only they can see them.
alter table jobs add column if not exists user_id uuid references users(id) on delete cascade;
create index if not exists jobs_user on jobs(user_id) where user_id is not null;
alter table profiles add column if not exists fields text[] not null default '{software,data}';
alter table users add column if not exists google_id text unique;
-- Sample accounts anyone could open without signing in. The app no longer makes them.
delete from users where is_demo;
alter table applications add column if not exists followed_up_on date;
alter table applications add column if not exists job_id uuid references jobs(id) on delete set null;
create unique index if not exists applications_user_job on applications(user_id, job_id);
`;

/** Real Postgres when a URL is given; otherwise embedded Postgres, on disk or in memory. */
export async function openDb(options: { url?: string; dir?: string } = {}): Promise<Db> {
  if (options.url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: options.url, max: 5 });
    // Hosted databases close idle connections when they go to sleep. The pool replaces them; without this, the app would crash.
    pool.on('error', (e) => console.warn(`Database: an idle connection closed (${e.message})`));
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
