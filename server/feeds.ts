import type { Job, Level } from '../shared/match.ts';
import { readPlaces } from '../shared/places.ts';
import { isGeneral, readRequirements } from '../shared/skills.ts';
import type { Kind } from '../shared/types.ts';
import type { Db } from './db.ts';

/** What a job board gives us, before we work out skills and level. */
export interface Raw {
  sourceId: string; url: string; title: string; company: string; html: string; postedAt: Date; expiresAt?: Date;
  location: string; places: Job['places']; remote: boolean; level?: string; type?: string;
}
type Listing = Omit<Job, 'id'> & { sourceId: string; expiresAt: string | null };
// Feeds are outside our control, so their JSON is checked as it's read.
type Get = (url: string) => Promise<any>;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•', hellip: '…' };
const decode = (s: string) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) => {
  if (name) return ENTITIES[name.toLowerCase()] ?? all;
  const code = hex ? parseInt(hex, 16) : Number(dec);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
});

export function plainText(html: string): string {
  // Some feeds send UTF-8 that was misread as Latin-1, which turns ’ into three odd characters.
  const fixed = html.replace(/[Â-ô][\u0080-¿]+/g, (bytes) => {
    const text = Buffer.from(bytes, 'latin1').toString('utf8');
    return text.includes('�') ? bytes : text;
  });
  // Others escape the tags, so decode those before removing them.
  const tagged = /&lt;\/?\w/.test(fixed) ? decode(fixed) : fixed;
  return decode(tagged.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/?(?:p|div|li|br|h\d|ul|ol|tr)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, ''))
    .replace(/[^\S\n]+/g, ' ').replace(/ ?\n[\s\n]*/g, '\n').trim();
}

const SOFTWARE = /\b(?:software|developers?|programmer|devops|sre|site reliability|front-?\s?end|back-?\s?end|full-?\s?stack|web|android|ios|mobile|flutter|react|python|java|javascript|typescript|node|php|golang|data (?:scien\w+|engineer\w*|analyst)|machine learning|ml|ai|llm|platform|cloud|infrastructure|security|qa|test|automation|database|kubernetes|computer vision|engineer(?:ing)? intern)\b/i;
const OTHER_WORK = /\b(?:sales|account (?:executive|manager)|business develop\w+|recruit\w*|talent|marketing|mechanical|electrical|civil|structural|chemical|manufacturing|hardware|nurse|clinical|physician|teacher|tutor|writer|copywriter|translator|transcri\w+|customer success|legal|counsel|finance|accountant|video editor|content|audio|voice|partnerships?|evaluation\w* specialist|ai train\w+|expert|security (?:guard|officer))\b/i;
export const isSoftwareJob = (title: string) => SOFTWARE.test(title) && !OTHER_WORK.test(title);

function isEnglish(text: string) {
  const all = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const common = all.filter((w) => ['the', 'and', 'to', 'of', 'with'].includes(w)).length;
  return all.length < 30 || common / all.length > 0.06;
}

/** The title is the best clue, then the years of experience asked for, then the board's own label. */
export function readLevel(title: string, stated = '', text = ''): Level | null {
  if (/\b(?:senior|sr|staff|principal|lead|head|director|manager|architect|vp|chief|iii|iv)\b/i.test(title)) return 'senior';
  if (/\b(?:intern|internship|junior|jr|graduate|grad|entry|trainee|apprentice|working student|werkstudent)\b/i.test(title)) return 'entry';
  if (/\b(?:mid|middle|ii)\b/i.test(title)) return 'mid';
  const found = /(\d{1,2})\s*(?:\+|(?:-|–|to)\s*\d{1,2}\s*\+?)?\s*years?['’]?\s+(?:of\s+)?(?:[\w-]+\s+){0,4}experience/i.exec(text)?.[1];
  const years = found === undefined || Number(found) >= 20 ? undefined : Number(found);
  if (years !== undefined && years >= 5) return 'senior';
  if (/mid/i.test(stated)) return 'mid';
  if (/senior|director|executive|manager/i.test(stated)) return 'senior';
  if (/entry|junior|intern/i.test(stated)) return (years ?? 0) >= 3 ? 'mid' : 'entry';
  return years === undefined ? null : years >= 2 ? 'mid' : 'entry';
}

const iso = (date?: Date) => (date && !Number.isNaN(date.getTime()) ? date.toISOString() : null);

/** Returns null for anything that isn't a software job we can read. */
export function toListing(source: string, raw: Raw): Listing | null {
  const title = plainText(raw.title).replace(/^[^\p{L}\p{N}([.]+/u, ''), company = plainText(raw.company), text = plainText(raw.html), postedAt = iso(raw.postedAt);
  if (!title || !company || !postedAt || !/^https?:\/\//i.test(raw.url)) return null;
  if (!isSoftwareJob(title) || !isEnglish(text)) return null;
  const { skills, choices } = readRequirements(`${title}\n${text}`);
  if ([...skills, ...choices.flat()].every(isGeneral)) return null;
  const type = raw.type ?? '';
  const kind: Kind = /\bintern(?:ship)?\b|werkstudent|working student/i.test(title) || /\bintern/i.test(type) ? 'internship' : /contract|freelance/i.test(type) ? 'contract' : 'job';
  return {
    source, sourceId: raw.sourceId, url: raw.url, title: title.slice(0, 160), company: company.slice(0, 120), level: readLevel(title, raw.level, text), kind,
    places: raw.places, location: raw.location.slice(0, 120), remote: raw.remote, skills, choices, summary: text.replace(/\n/g, ' ').slice(0, 320), postedAt, expiresAt: iso(raw.expiresAt),
  };
}

function list(value: unknown): any[] {
  if (!Array.isArray(value)) throw new Error('the feed has changed shape');
  return value;
}
const joined = (value: unknown) => (Array.isArray(value) ? value.join(', ') : String(value ?? ''));

/** Himalayas can search by country, so we ask separately for jobs open to everyone and jobs open to one country. */
async function himalayas(get: Get, where: string): Promise<Raw[]> {
  const search = (q: string, page: number, extra = '') => `q=${encodeURIComponent(q)}&page=${page}&${where}${extra}`;
  const searches = [
    ...[1, 2, 3, 4].map((page) => search('software engineer', page)),
    ...['developer', 'data engineer', 'machine learning', 'devops'].flatMap((q) => [1, 2].map((page) => search(q, page))),
    ...['software', 'developer', 'intern'].map((q) => search(q, 1, '&seniority=Entry-level')),
  ];
  const out: Raw[] = [];
  for (const query of searches) {
    const { jobs } = await get(`https://himalayas.app/jobs/api/search?sort=recent&${query}`);
    for (const j of list(jobs)) {
      const only: string[] = j.locationRestrictions ?? [];
      out.push({
        sourceId: j.guid, url: j.guid, title: j.title, company: j.companyName, html: j.description ?? '', postedAt: new Date(j.pubDate * 1000), expiresAt: new Date(j.expiryDate * 1000),
        places: only.length ? readPlaces(only) : ['*'], location: only.length === 0 ? 'Anywhere' : only.length > 3 ? `${only.length} countries` : only.join(', '), remote: true, level: joined(j.seniority), type: j.employmentType,
      });
    }
  }
  return out;
}

interface Feed { source: string; load: (get: Get) => Promise<Raw[]> }

const FEEDS: Record<string, Feed> = {
  himalayas: { source: 'Himalayas', load: (get) => himalayas(get, 'worldwide=true') },
  jobicy: {
    source: 'Jobicy',
    load: async (get) => {
      const out: Raw[] = [];
      for (const industry of ['engineering', 'data-science']) {
        const { jobs } = await get(`https://jobicy.com/api/jobs?count=100&industry=${industry}`);
        for (const j of list(jobs)) {
          const location = joined(j.jobGeo).replace(/\s+/g, ' ');
          out.push({ sourceId: String(j.id), url: j.url, title: j.jobTitle, company: j.companyName, html: j.jobDescription ?? '', postedAt: new Date(j.pubDate), expiresAt: new Date(j.expiryDate), places: readPlaces(location), location, remote: true, level: joined(j.jobLevel), type: joined(j.jobType) });
        }
      }
      return out;
    },
  },
  remoteok: {
    source: 'Remote OK',
    // The first entry is their terms, not a job.
    load: async (get) => list(await get('https://remoteok.com/api')).filter((j) => j.id).map((j) => {
      const location = plainText(j.location ?? '');
      return { sourceId: String(j.id), url: j.url, title: j.position ?? '', company: j.company ?? '', html: j.description ?? '', postedAt: new Date(j.date), places: readPlaces(location), location, remote: true };
    }),
  },
  arbeitnow: {
    source: 'Arbeitnow',
    load: async (get) => {
      const out: Raw[] = [];
      for (const page of [1, 2, 3]) {
        const { data } = await get(`https://www.arbeitnow.com/api/job-board-api?page=${page}`);
        for (const j of list(data)) out.push({ sourceId: j.slug, url: j.url, title: j.title, company: j.company_name, html: j.description ?? '', postedAt: new Date(j.created_at * 1000), places: readPlaces(j.location ?? ''), location: j.location ?? '', remote: Boolean(j.remote), type: joined(j.job_types) });
      }
      return out;
    },
  },
};
const countryFeed = (code: string): Feed => ({ source: 'Himalayas', load: (get) => himalayas(get, `country=${code}&exclude_worldwide=true`) });
export const countryKey = (code: string) => `himalayas:${code}`;

async function store(db: Db, listings: Listing[]) {
  const unique = [...new Map(listings.map((l) => [l.sourceId, l])).values()];
  await db.query(
    `insert into jobs (source, source_id, url, title, company, level, kind, places, location, remote, skills, choices, summary, posted_at, expires_at)
     select "source", "sourceId", "url", "title", "company", "level", "kind", "places", "location", "remote", "skills", "choices", "summary", "postedAt", "expiresAt"
     from jsonb_to_recordset($1::jsonb) as x("source" text, "sourceId" text, "url" text, "title" text, "company" text, "level" text, "kind" text, "places" text[], "location" text,
       "remote" boolean, "skills" text[], "choices" jsonb, "summary" text, "postedAt" timestamptz, "expiresAt" timestamptz)
     on conflict (source, source_id) do update set url = excluded.url, title = excluded.title, company = excluded.company, level = excluded.level, kind = excluded.kind, places = excluded.places,
       location = excluded.location, remote = excluded.remote, skills = excluded.skills, choices = excluded.choices, summary = excluded.summary, expires_at = excluded.expires_at, seen_at = now()`, [JSON.stringify(unique)]);
  return unique.length;
}

const fetchJson: Get = async (url) => {
  const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  return res.json();
};

/** Keeps the jobs table fresh. Each feed is read at most once every six hours, one request at a time. */
export function createRefresher(db: Db, { get = fetchJson, gap = 700 }: { get?: Get; gap?: number } = {}) {
  let queue = Promise.resolve();
  const polite: Get = async (url) => {
    const data = await get(url);
    await new Promise((done) => setTimeout(done, gap));
    return data;
  };

  async function refresh() {
    const countries = await db.query<{ country: string }>('select distinct country from profiles');
    const feeds = [...countries.map(({ country }) => [countryKey(country), countryFeed(country)] as const), ...Object.entries(FEEDS)];
    for (const [key, feed] of feeds) {
      // After a failure, wait an hour before trying that feed again.
      const recent = await db.query(
        `select 1 from feed_runs where feed = $1 and (ok_at > now() - interval '6 hours' or (error is not null and tried_at > now() - interval '1 hour'))`, [key]);
      if (recent.length) continue;
      let error: string | null = null;
      try {
        const listings = (await feed.load(polite)).map((raw) => toListing(feed.source, raw)).filter((l) => l !== null);
        console.log(`Jobs: ${key} gave ${await store(db, listings)} software jobs`);
      } catch (e) {
        error = (e as Error).message;
        console.error(`Jobs: could not read ${key}: ${error}`);
      }
      await db.query(
        `insert into feed_runs (feed, ok_at, error) values ($1, case when $2::text is null then now() end, $2)
         on conflict (feed) do update set ok_at = coalesce(excluded.ok_at, feed_runs.ok_at), tried_at = now(), error = excluded.error`, [key, error]);
    }
    await db.query(`delete from jobs where expires_at < now() or seen_at < now() - interval '7 days' or posted_at < now() - interval '90 days'`);
  }

  return () => (queue = queue.then(refresh).catch((e) => console.error('Jobs: refresh failed', e)));
}
