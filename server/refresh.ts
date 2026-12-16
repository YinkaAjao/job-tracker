import { findEmployers, readEmployers } from './companies.ts';
import type { Db } from './db.ts';
import { countryFeed, countryKey, EMPLOYERS_KEY, FEEDS, readAll, store, type Get } from './feeds.ts';

export const fetchAny: Get = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  return /json/.test(res.headers.get('content-type') ?? '') ? res.json() : res.text();
};

/** Keeps the jobs table fresh. Each feed is read at most once every six hours, one request at a time. */
export function createRefresher(db: Db, { get = fetchAny, gap = 700 }: { get?: Get; gap?: number } = {}) {
  let queue = Promise.resolve();
  const polite: Get = async (url) => {
    try { return await get(url); } finally { await new Promise((done) => setTimeout(done, gap)); }
  };
  const finish = (key: string, error: string | null) => db.query(
    `insert into feed_runs (feed, ok_at, error) values ($1, case when $2::text is null then now() end, $2)
     on conflict (feed) do update set ok_at = coalesce(excluded.ok_at, feed_runs.ok_at), tried_at = now(), error = excluded.error`, [key, error]);

  async function refresh() {
    const countries = await db.query<{ country: string }>('select distinct country from profiles');
    for (const [key, feed] of [...countries.map(({ country }) => [countryKey(country), countryFeed(country)] as const), ...Object.entries(FEEDS)]) {
      // After a failure, wait an hour before trying that feed again.
      const recent = await db.query(
        `select 1 from feed_runs where feed = $1 and (ok_at > now() - interval '6 hours' or (error is not null and tried_at > now() - interval '1 hour'))`, [key]);
      if (recent.length) continue;
      let error: string | null = null;
      try {
        const listings = await readAll(feed.source, await feed.load(polite));
        await store(db, listings);
        console.log(`Jobs: ${key} gave ${listings.length} jobs`);
      } catch (e) {
        error = (e as Error).message;
        console.error(`Jobs: could not read ${key}: ${error}`);
      }
      await finish(key, error);
    }
    await readEmployers(db, polite);
    await finish(EMPLOYERS_KEY, null);
    // Employers take their own adverts down, so those can stay for up to a year.
    // Adverts saved to someone's board are kept, so they can still read them before an interview.
    await db.query(`delete from jobs j where (expires_at < now() or (user_id is null and seen_at < now() - interval '7 days') or (posted_at < now() - interval '90 days' and source not like '%careers page') or posted_at < now() - interval '1 year') and not exists (select 1 from applications a where a.job_id = j.id)`);
    await findEmployers(db, polite);
  }

  return () => (queue = queue.then(refresh).catch((e) => console.error('Jobs: refresh failed', e)));
}
