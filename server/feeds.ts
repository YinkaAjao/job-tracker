import { moneyRequest, yearsAsked } from '../shared/checks.ts';
import { readField } from '../shared/fields.ts';
import { careersPage, type Job, type Level } from '../shared/match.ts';
import { isRemote } from '../shared/pasted.ts';
import { readPlaces } from '../shared/places.ts';
import { isGeneral, readRequirements } from '../shared/skills.ts';
import type { Kind } from '../shared/types.ts';
import { plainText, readable, salaryText, summarise } from './advert.ts';
import type { Db } from './db.ts';
import { EMPLOYERS } from './employers.ts';

/** What a job board gives us, before we work out skills and level. */
export interface Raw {
  /** Only when it differs from the feed's own name. */
  source?: string;
  sourceId: string; url: string; title: string; company: string; html: string; postedAt: Date; expiresAt?: Date;
  location: string; places: Job['places']; remote: boolean; level?: string; type?: string; categories?: string[]; excerpt?: string; salary?: string;
}
type Listing = Omit<Job, 'id' | 'paid'> & { sourceId: string; expiresAt: string | null; type: string; salary: string; summary: string; description: string };
// Feeds are outside our control, so their JSON is checked as it's read.
type Get = (url: string) => Promise<any>;

function isEnglish(text: string) {
  const all = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const common = all.filter((w) => ['the', 'and', 'to', 'of', 'with'].includes(w)).length;
  return all.length < 30 || common / all.length > 0.06;
}

/** Adult work, "start your own business" offers and referral schemes, which aren't jobs to match against a CV. */
const NOT_A_JOB = /18\+|\bonlyfans\b|\bfan chat\b|\byour own\b.*\b(?:desk|product|business|agency)\b|\brefer a friend\b|\breferral program\b|\bprofit share\b|\btalent (?:pool|community)\b|\bpooling\b/i;

/** Companies whose adverts are nearly all paid AI-training tasks, however the job title reads: "Accountant" there means checking a model's accounting answers. */
const AI_TASKS = /^(?:mercor|alignerr|rise data labs|xperteez|telus international ai|outlier|dataannotation)\b/i;
/** These also advertise ordinary jobs, so the advert has to say it. */
const SOME_AI_TASKS = /^(?:micro1|invisible technologies|turing)\b/i;
const TRAINS_AI = /\b(?:help(?:ing)? (?:\w+ )?(?:train|improve|shape)|train(?:ing)?|evaluat\w+) (?:[\w-]+ ){0,4}(?:ai|llms?|language) (?:models?|systems?|agents?)\b|\b(?:ai|model) training\b|\btraining data\b|\bfrontier (?:ai )?(?:models?|labs?)\b/i;

/** Managers of accounts, projects or social media aren't necessarily senior; managers of engineers are. */
const PEOPLE_MANAGER = /\b(?:engineering|development|software|data|general|regional|country|finance|marketing|sales|hr|operations|senior) manager\b/i;

/** The title is the best clue, then the years of experience asked for, then the board's own label. */
export function readLevel(title: string, stated = '', text = ''): Level | null {
  if (/\b(?:senior|sr|staff(?! (?:accountant|nurse|writer|attorney))|principal|lead(?! gen)|head|director|architect|vp|chief(?! of staff)|cfo|cto|iii|iv)\b/i.test(title) || PEOPLE_MANAGER.test(title)) return 'senior';
  if (/\b(?:intern|internship|junior|jr|graduate|grad|entry|trainee|apprentice|working student|werkstudent)\b/i.test(title)) return 'entry';
  if (/\b(?:mid|middle|ii)\b/i.test(title)) return 'mid';
  const years = yearsAsked(text);
  if (years !== null && years >= 5) return 'senior';
  if (/mid/i.test(stated)) return 'mid';
  if (/senior|director|executive|manager/i.test(stated)) return 'senior';
  if (/entry|junior|intern/i.test(stated)) return (years ?? 0) >= 3 ? 'mid' : 'entry';
  return years === null ? null : years >= 2 ? 'mid' : 'entry';
}

const iso = (date?: Date) => (date && !Number.isNaN(date.getTime()) ? date.toISOString() : null);

export function readType(title: string, stated: string): string {
  if (/\bintern(?:ship)?\b|werkstudent|working student/i.test(title) || /\bintern/i.test(stated)) return 'Internship';
  if (/contract|freelance/i.test(stated) || /\b(?:contract|contractor|freelance)\b/i.test(title)) return 'Contract';
  if (/part[ -]?time|teilzeit/i.test(stated)) return 'Part-time';
  return /full[ -]?time|vollzeit|permanent/i.test(stated) ? 'Full-time' : '';
}

/** Returns null for anything we can't match: not a job, not in English, or naming no skills we know. */
export function toListing(source: string, raw: Raw): Listing | null {
  const title = plainText(raw.title).replace(/^[^\p{L}\p{N}([.]+/u, ''), company = plainText(raw.company), text = plainText(raw.html), postedAt = iso(raw.postedAt);
  if (!title || !company || !postedAt || !/^https?:\/\//i.test(raw.url)) return null;
  if (NOT_A_JOB.test(title) || !isEnglish(text)) return null;
  const { skills, choices } = readRequirements(`${title}\n${text}`);
  if ([...skills, ...choices.flat()].every(isGeneral)) return null;
  const type = readType(title, raw.type ?? ''), description = readable(raw.html);
  const kind: Kind = type === 'Internship' ? 'internship' : type === 'Contract' ? 'contract' : 'job';
  return {
    source, sourceId: raw.sourceId, url: raw.url, title: title.slice(0, 160), company: company.slice(0, 120), field: AI_TASKS.test(company) || (SOME_AI_TASKS.test(company) && TRAINS_AI.test(text)) ? 'labelling' : readField(title, raw.categories, text), level: readLevel(title, raw.level, text), kind,
    places: raw.places, location: raw.location.slice(0, 120), remote: raw.remote, skills, choices, postedAt, expiresAt: iso(raw.expiresAt),
    years: yearsAsked(text), asksMoney: moneyRequest(text) !== null,
    type, salary: raw.salary ?? '', summary: summarise(raw.excerpt ? plainText(raw.excerpt) : '', description), description,
  };
}

function list(value: unknown): any[] {
  if (!Array.isArray(value)) throw new Error('the feed has changed shape');
  return value;
}
const joined = (value: unknown) => (Array.isArray(value) ? value.join(', ') : String(value ?? ''));

/** Himalayas can search by country, so we ask separately for jobs open to everyone and jobs open to one country. */
async function himalayas(get: Get, where: string): Promise<Raw[]> {
  const out: Raw[] = [];
  // Every kind of work, newest first, then extra entry-level jobs.
  for (const [extra, pages] of [['', 30], ['&seniority=Entry-level', 10]] as const) for (let page = 1, last = false; page <= pages && !last; page++) {
    const { jobs, totalCount } = await get(`https://himalayas.app/jobs/api/search?sort=recent&page=${page}&${where}${extra}`);
    last = !list(jobs).length || page * list(jobs).length >= Number(totalCount ?? 0);
    for (const j of list(jobs)) {
      const only: string[] = j.locationRestrictions ?? [];
      out.push({
        // Their terms ask for this exact link on every Apply button.
        sourceId: j.guid, url: j.applicationLink || j.guid, title: j.title, company: j.companyName, html: j.description ?? '', postedAt: new Date(j.pubDate * 1000), expiresAt: new Date(j.expiryDate * 1000),
        places: only.length ? readPlaces(only) : ['*'], location: only.length === 0 ? 'Anywhere' : only.length > 3 ? `${only.length} countries` : only.join(', '), remote: true, level: joined(j.seniority), type: j.employmentType,
        categories: [...(j.categories ?? []), ...(j.parentCategories ?? [])], excerpt: j.excerpt ?? '', salary: salaryText(j.minSalary, j.maxSalary, j.currency, j.salaryPeriod),
      });
    }
  }
  return out;
}

/** Employers' own vacancies. One changing or closing its board doesn't affect the others. */
async function employers(get: Get): Promise<Raw[]> {
  const out: Raw[] = [], failed: string[] = [];
  for (const { name, on, board } of EMPLOYERS) {
    try {
      if (on === 'greenhouse') {
        const { jobs } = await get(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`);
        for (const j of list(jobs)) {
          const location = plainText(j.location?.name ?? ''), stated = (j.metadata ?? []).filter((m: any) => /employment|type|length/i.test(m?.name ?? '') && typeof m?.value === 'string').map((m: any) => m.value).join(', ');
          // "Flexible" means any of the countries they work in.
          const remote = isRemote(j.title, location) || /\b(?:flexible|anywhere|global)\b/i.test(location);
          out.push({ source: careersPage(name), sourceId: String(j.id), url: j.absolute_url, title: j.title, company: name, html: j.content ?? '', postedAt: new Date(j.first_published ?? j.updated_at), expiresAt: j.application_deadline ? new Date(j.application_deadline) : undefined, places: readPlaces(location), location, remote, type: stated, categories: (j.departments ?? []).map((d: any) => String(d.name)) });
        }
      } else if (on === 'lever') {
        for (const j of list(await get(`https://api.lever.co/v0/postings/${board}?mode=json`))) {
          const names: string[] = j.categories?.allLocations ?? [j.categories?.location].filter(Boolean), location = names.join(', ');
          const html = [j.description, ...(j.lists ?? []).map((l: any) => `<h3>${l.text}</h3><ul>${l.content}</ul>`), j.additional].filter(Boolean).join('\n');
          out.push({ source: careersPage(name), sourceId: j.id, url: j.hostedUrl, title: j.text, company: name, html, postedAt: new Date(j.createdAt), places: readPlaces(location), location, remote: j.workplaceType === 'remote' || isRemote(j.text, location), type: String(j.categories?.commitment ?? ''), categories: [joined(j.categories?.department), joined(j.categories?.team)] });
        }
      } else {
        const { jobs } = await get(`https://api.ashbyhq.com/posting-api/job-board/${board}`);
        for (const j of list(jobs)) {
          if (j.isListed === false) continue;
          const all = [j, ...(j.secondaryLocations ?? [])].flatMap((l: any) => [l.location, l.address?.postalAddress?.addressCountry]).filter((l: unknown): l is string => typeof l === 'string' && l !== '');
          const names = [...new Set([j.location, ...(j.secondaryLocations ?? []).map((l: any) => l.location)].filter(Boolean))];
          out.push({ source: careersPage(name), sourceId: j.id, url: j.jobUrl, title: j.title, company: name, html: j.descriptionHtml ?? '', postedAt: new Date(j.publishedAt), places: readPlaces(all.join(', ')), location: names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', '), remote: Boolean(j.isRemote), type: String(j.employmentType ?? '').replace(/(?<=[a-z])(?=[A-Z])/g, '-'), categories: [joined(j.department), joined(j.team)] });
        }
      }
    } catch (e) { failed.push(`${name}: ${(e as Error).message}`); }
  }
  if (failed.length) console.warn(`Jobs: skipped ${failed.join('; ')}`);
  if (failed.length === EMPLOYERS.length) throw new Error('no employer could be read');
  return out;
}

interface Feed { source: string; load: (get: Get) => Promise<Raw[]> }

const FEEDS: Record<string, Feed> = {
  employers: { source: 'Employers', load: employers },
  himalayas: { source: 'Himalayas', load: (get) => himalayas(get, 'worldwide=true') },
  jobicy: {
    source: 'Jobicy',
    load: async (get) => {
      const out: Raw[] = [];
      // All of the newest, then more from the fields that get crowded out.
      for (const industry of ['', 'engineering', 'data-science', 'supporting', 'design-multimedia', 'accounting-finance', 'admin-support', 'hr', 'education', 'healthcare']) {
        const { jobs } = await get(`https://jobicy.com/api/jobs?count=100${industry && `&industry=${industry}`}`);
        for (const j of list(jobs)) {
          const location = joined(j.jobGeo).replace(/\s+/g, ' ');
          out.push({ sourceId: String(j.id), url: j.url, title: j.jobTitle, company: j.companyName, html: j.jobDescription ?? '', postedAt: new Date(j.pubDate), expiresAt: new Date(j.expiryDate), places: readPlaces(location), location, remote: true, level: joined(j.jobLevel), type: joined(j.jobType), categories: [joined(j.jobIndustry)], excerpt: j.jobExcerpt ?? '', salary: salaryText(j.salaryMin, j.salaryMax, j.salaryCurrency, j.salaryPeriod) });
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
      return { sourceId: String(j.id), url: j.url, title: j.position ?? '', company: j.company ?? '', html: j.description ?? '', postedAt: new Date(j.date), places: readPlaces(location), location, remote: true, salary: salaryText(j.salary_min, j.salary_max, 'USD', 'yearly') };
    }),
  },
  arbeitnow: {
    source: 'Arbeitnow',
    load: async (get) => {
      const out: Raw[] = [];
      for (const page of [1, 2, 3]) {
        const { data } = await get(`https://www.arbeitnow.com/api/job-board-api?page=${page}`);
        for (const j of list(data)) out.push({ sourceId: j.slug, url: j.url, title: j.title, company: j.company_name, html: j.description ?? '', postedAt: new Date(j.created_at * 1000), places: readPlaces(j.location ?? ''), location: j.location ?? '', remote: Boolean(j.remote), type: joined(j.job_types), categories: [joined(j.tags)] });
      }
      return out;
    },
  },
};
const countryFeed = (code: string): Feed => ({ source: 'Himalayas', load: (get) => himalayas(get, `country=${code}&exclude_worldwide=true`) });
const countryKey = (code: string) => `himalayas:${code}`;
/** Every feed that has to be read before someone in this country sees the full list. */
export const feedsFor = (code: string) => [countryKey(code), ...Object.keys(FEEDS)];

/** Some employers leave adverts up for years. After one, the job has most likely been filled. */
const TOO_OLD = 365 * 86_400_000;

/** Reading an advert takes a few milliseconds, so let waiting requests go first between each one. */
async function readAll(source: string, raws: Raw[]): Promise<Listing[]> {
  const out = new Map<string, Listing>();
  for (const raw of raws) {
    if (raw.postedAt.getTime() < Date.now() - TOO_OLD) continue;
    const listing = toListing(raw.source ?? source, raw);
    if (listing) out.set(`${listing.source} ${listing.sourceId}`, listing);
    await new Promise((next) => setImmediate(next));
  }
  return [...out.values()];
}

async function store(db: Db, listings: Listing[]) {
  await db.query(
    `insert into jobs (source, source_id, url, title, company, field, type, salary, summary, description, level, kind, places, location, remote, skills, choices, posted_at, expires_at, years, asks_money)
     select "source", "sourceId", "url", "title", "company", "field", "type", "salary", "summary", "description", "level", "kind", "places", "location", "remote", "skills", "choices", "postedAt", "expiresAt", "years", "asksMoney"
     from jsonb_to_recordset($1::jsonb) as x("source" text, "sourceId" text, "url" text, "title" text, "company" text, "field" text, "type" text, "salary" text, "summary" text, "description" text, "level" text, "kind" text, "places" text[], "location" text,
       "remote" boolean, "skills" text[], "choices" jsonb, "postedAt" timestamptz, "expiresAt" timestamptz, "years" smallint, "asksMoney" boolean)
     on conflict (source, source_id) do update set url = excluded.url, title = excluded.title, company = excluded.company, field = excluded.field, type = excluded.type, salary = excluded.salary, summary = excluded.summary, description = excluded.description, level = excluded.level, kind = excluded.kind, places = excluded.places,
       location = excluded.location, remote = excluded.remote, skills = excluded.skills, choices = excluded.choices, expires_at = excluded.expires_at, years = excluded.years, asks_money = excluded.asks_money, seen_at = now()`, [JSON.stringify(listings)]);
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
        const listings = await readAll(feed.source, await feed.load(polite));
        for (let i = 0; i < listings.length; i += 100) await store(db, listings.slice(i, i + 100));
        console.log(`Jobs: ${key} gave ${listings.length} jobs`);
      } catch (e) {
        error = (e as Error).message;
        console.error(`Jobs: could not read ${key}: ${error}`);
      }
      await db.query(
        `insert into feed_runs (feed, ok_at, error) values ($1, case when $2::text is null then now() end, $2)
         on conflict (feed) do update set ok_at = coalesce(excluded.ok_at, feed_runs.ok_at), tried_at = now(), error = excluded.error`, [key, error]);
    }
    // Employers take their own adverts down, so those can stay for up to a year.
    // Adverts saved to someone's board are kept, so they can still read them before an interview.
    await db.query(`delete from jobs j where (expires_at < now() or (user_id is null and seen_at < now() - interval '7 days') or (posted_at < now() - interval '90 days' and source not like '%careers page') or posted_at < now() - interval '1 year') and not exists (select 1 from applications a where a.job_id = j.id)`);
  }

  return () => (queue = queue.then(refresh).catch((e) => console.error('Jobs: refresh failed', e)));
}
