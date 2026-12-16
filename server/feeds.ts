import { moneyRequest, yearsAsked } from '../shared/checks.ts';
import { readField } from '../shared/fields.ts';
import type { Job, Level } from '../shared/match.ts';
import { placesFromAdvert, readPlaces } from '../shared/places.ts';
import { isGeneral, readRequirements } from '../shared/skills.ts';
import type { Kind } from '../shared/types.ts';
import { plainText, readable, salaryText, summarise } from './advert.ts';
import type { Db } from './db.ts';

/** What a job board gives us, before we work out skills and level. */
export interface Raw {
  sourceId: string; url: string; title: string; company: string; html: string; postedAt: Date; expiresAt?: Date;
  location: string; places: Job['places']; remote: boolean; level?: string; type?: string; categories?: string[]; excerpt?: string; salary?: string;
}
type Listing = Omit<Job, 'id' | 'paid'> & { sourceId: string; expiresAt: string | null; type: string; salary: string; summary: string; description: string };
// Feeds are outside our control, so their JSON is checked as it's read.
export type Get = (url: string) => Promise<any>;

function isEnglish(text: string) {
  const all = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const common = all.filter((w) => ['the', 'and', 'to', 'of', 'with'].includes(w)).length;
  return all.length < 30 || common / all.length > 0.06;
}

/** Adult work, "start your own business" offers and referral schemes, which aren't jobs to match against a CV. */
const NOT_A_JOB = /18\+|\bonlyfans\b|\bfan chat\b|\byour own\b.*\b(?:desk|product|business|agency)\b|\brefer a friend\b|\breferral program\b|\bprofit share\b|\btalent (?:pool|community)\b|\bpooling\b/i;

/** Companies whose adverts are nearly all paid AI-training tasks, however the job title reads: "Accountant" there means checking a model's accounting answers. */
const AI_TASKS = /^(?:mercor|alignerr|rise data labs|xperteez|telus international ai|welo global|outlier|dataannotation)\b/i;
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
    places: raw.places ?? (raw.remote ? placesFromAdvert(title, text) : null), location: raw.location.slice(0, 120), remote: raw.remote, skills, choices, postedAt, expiresAt: iso(raw.expiresAt),
    years: yearsAsked(text), asksMoney: moneyRequest(text) !== null,
    type, salary: raw.salary ?? '', summary: summarise(raw.excerpt ? plainText(raw.excerpt) : '', description), description,
  };
}

export function list(value: unknown): any[] {
  if (!Array.isArray(value)) throw new Error('the feed has changed shape');
  return value;
}
export const joined = (value: unknown) => (Array.isArray(value) ? value.join(', ') : String(value ?? ''));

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

interface Feed { source: string; load: (get: Get) => Promise<Raw[]> }

export const FEEDS: Record<string, Feed> = {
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
export const countryFeed = (code: string): Feed => ({ source: 'Himalayas', load: (get) => himalayas(get, `country=${code}&exclude_worldwide=true`) });
export const countryKey = (code: string) => `himalayas:${code}`;
/** Employers' own pages are read one by one, in companies.ts. */
export const EMPLOYERS_KEY = 'employers';
/** Every feed that has to be read before someone in this country sees the full list. */
export const feedsFor = (code: string) => [countryKey(code), ...Object.keys(FEEDS), EMPLOYERS_KEY];

/** Some employers leave adverts up for years. After one, the job has most likely been filled. */
const TOO_OLD = 365 * 86_400_000;

/** Reading an advert takes a few milliseconds, so let waiting requests go first between each one. */
export async function readAll(source: string, raws: Raw[]): Promise<Listing[]> {
  const out = new Map<string, Listing>();
  for (const raw of raws) {
    if (raw.postedAt.getTime() < Date.now() - TOO_OLD) continue;
    const listing = toListing(source, raw);
    if (listing) out.set(`${listing.source} ${listing.sourceId}`, listing);
    await new Promise((next) => setImmediate(next));
  }
  return [...out.values()];
}

export async function store(db: Db, listings: Listing[]) {
  for (let i = 0; i < listings.length; i += 100) await db.query(
    `insert into jobs (source, source_id, url, title, company, field, type, salary, summary, description, level, kind, places, location, remote, skills, choices, posted_at, expires_at, years, asks_money)
     select "source", "sourceId", "url", "title", "company", "field", "type", "salary", "summary", "description", "level", "kind", "places", "location", "remote", "skills", "choices", "postedAt", "expiresAt", "years", "asksMoney"
     from jsonb_to_recordset($1::jsonb) as x("source" text, "sourceId" text, "url" text, "title" text, "company" text, "field" text, "type" text, "salary" text, "summary" text, "description" text, "level" text, "kind" text, "places" text[], "location" text,
       "remote" boolean, "skills" text[], "choices" jsonb, "postedAt" timestamptz, "expiresAt" timestamptz, "years" smallint, "asksMoney" boolean)
     on conflict (source, source_id) do update set url = excluded.url, title = excluded.title, company = excluded.company, field = excluded.field, type = excluded.type, salary = excluded.salary, summary = excluded.summary, description = excluded.description, level = excluded.level, kind = excluded.kind, places = excluded.places,
       location = excluded.location, remote = excluded.remote, skills = excluded.skills, choices = excluded.choices, expires_at = excluded.expires_at, years = excluded.years, asks_money = excluded.asks_money, seen_at = now()`, [JSON.stringify(listings.slice(i, i + 100))]);
}
