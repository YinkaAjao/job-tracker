import { careersPage } from '../shared/match.ts';
import { isRemote } from '../shared/pasted.ts';
import { placesFromAdvert, readPlaces } from '../shared/places.ts';
import { plainText } from './advert.ts';
import type { Db } from './db.ts';
import { EMPLOYERS, STARTERS } from './employers.ts';
import { joined, list, readAll, store, type Get, type Raw } from './feeds.ts';

/** Hiring systems that publish a company's vacancies for anyone to read. */
export type System = 'greenhouse' | 'ashby' | 'lever' | 'workable';
interface Employer { name: string; on: System; board: string; /** Keep all its jobs, not just those open to our users. */ listed: boolean }
export interface Added { name: string; total: number; open: number; /** Its job page, so people can check it's the right company. */ page: string }

const SYSTEMS: Record<System, {
  /** `brief` leaves out the adverts themselves, where that's possible. */
  jobs: (board: string, brief: boolean) => string;
  page: (board: string) => string;
  name: (get: Get, board: string) => Promise<string>;
  read: (data: any) => Omit<Raw, 'company'>[];
}> = {
  greenhouse: {
    jobs: (board, brief) => `https://boards-api.greenhouse.io/v1/boards/${board}/jobs${brief ? '' : '?content=true'}`,
    page: (board) => `https://job-boards.greenhouse.io/${board}`,
    name: async (get, board) => String((await get(`https://boards-api.greenhouse.io/v1/boards/${board}`)).name ?? ''),
    read: ({ jobs }) => list(jobs).map((j) => {
      const location = plainText(j.location?.name ?? ''), stated = (j.metadata ?? []).filter((m: any) => /employment|type|length/i.test(m?.name ?? '') && typeof m?.value === 'string').map((m: any) => m.value).join(', ');
      // "Flexible" means any of the countries they work in.
      const remote = isRemote(j.title, location) || /\b(?:flexible|anywhere|global)\b/i.test(location);
      return { sourceId: String(j.id), url: j.absolute_url, title: j.title, html: j.content ?? '', postedAt: new Date(j.first_published ?? j.updated_at), expiresAt: j.application_deadline ? new Date(j.application_deadline) : undefined, places: readPlaces(location), location, remote, type: stated, categories: (j.departments ?? []).map((d: any) => String(d.name)) };
    }),
  },
  ashby: {
    jobs: (board) => `https://api.ashbyhq.com/posting-api/job-board/${board}`,
    page: (board) => `https://jobs.ashbyhq.com/${board}`,
    name: (get, board) => pageTitle(get, `https://jobs.ashbyhq.com/${board}`),
    read: ({ jobs }) => list(jobs).filter((j) => j.isListed !== false).map((j) => {
      const all = [j, ...(j.secondaryLocations ?? [])].flatMap((l: any) => [l.location, l.address?.postalAddress?.addressCountry]).filter((l: unknown): l is string => typeof l === 'string' && l !== '');
      const names = [...new Set([j.location, ...(j.secondaryLocations ?? []).map((l: any) => l.location)].filter(Boolean))];
      return { sourceId: j.id, url: j.jobUrl, title: j.title, html: j.descriptionHtml ?? '', postedAt: new Date(j.publishedAt), places: readPlaces(all.join(', ')), location: names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', '), remote: Boolean(j.isRemote), type: String(j.employmentType ?? '').replace(/(?<=[a-z])(?=[A-Z])/g, '-'), categories: [joined(j.department), joined(j.team)] };
    }),
  },
  lever: {
    jobs: (board) => `https://api.lever.co/v0/postings/${board}?mode=json`,
    page: (board) => `https://jobs.lever.co/${board}`,
    name: (get, board) => pageTitle(get, `https://jobs.lever.co/${board}`),
    read: (data) => list(data).map((j) => {
      const names: string[] = j.categories?.allLocations ?? [j.categories?.location].filter(Boolean), location = names.join(', ');
      const html = [j.description, ...(j.lists ?? []).map((l: any) => `<h3>${l.text}</h3><ul>${l.content}</ul>`), j.additional].filter(Boolean).join('\n');
      return { sourceId: j.id, url: j.hostedUrl, title: j.text, html, postedAt: new Date(j.createdAt), places: readPlaces(location), location, remote: j.workplaceType === 'remote' || isRemote(j.text, location), type: String(j.categories?.commitment ?? ''), categories: [joined(j.categories?.department), joined(j.categories?.team)] };
    }),
  },
  workable: {
    jobs: (board, brief) => `https://apply.workable.com/api/v1/widget/accounts/${board}${brief ? '' : '?details=true'}`,
    page: (board) => `https://apply.workable.com/${board}/`,
    name: async (get, board) => String((await get(`https://apply.workable.com/api/v1/widget/accounts/${board}`)).name ?? ''),
    // A job open in several places is listed once for each of them.
    read: ({ jobs }) => [...Map.groupBy(list(jobs), (j) => String(j.shortcode)).values()].map((copies) => {
      const j = copies[0], names = [...new Set(copies.map((c) => [c.city, c.country].filter(Boolean).join(', ')).filter(Boolean))];
      return { sourceId: String(j.shortcode), url: j.url, title: j.title, html: j.description ?? '', postedAt: new Date(j.published_on ?? j.created_at), places: readPlaces(names.join(', ')), location: names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', '), remote: Boolean(j.telecommuting), type: String(j.employment_type ?? ''), categories: [joined(j.department), joined(j.function)] };
    }),
  },
};
const ALL = Object.keys(SYSTEMS) as System[];

async function pageTitle(get: Get, url: string) {
  return plainText(String(await get(url)).match(/<title>([^<]*)/i)?.[1] ?? '').replace(/ jobs$/i, '');
}

const fetchBoard = async (get: Get, on: System, board: string, brief: boolean) => SYSTEMS[on].read(await get(SYSTEMS[on].jobs(board, brief)));
/** Workable soon refuses us if we guess a lot of names, so it's only asked about companies people add. */
const GUESS = ALL.filter((on) => on !== 'workable');

/** Tries one name on several systems at once. They're separate sites, so each still gets one request at a time. */
async function tryName(get: Get, board: string, systems: System[], patience = 30_000) {
  const answers = await Promise.allSettled(systems.map((on) => {
    let timer: NodeJS.Timeout;
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`${on} took too long`)), patience); });
    return Promise.race([fetchBoard(get, on, board, true), late]).finally(() => clearTimeout(timer));
  }));
  return {
    boards: answers.flatMap((a, i) => (a.status === 'fulfilled' ? [{ on: systems[i]!, board, jobs: a.value }] : [])),
    error: answers.find((a) => a.status === 'rejected' && !notFound(a.reason)) as PromiseRejectedResult | undefined,
  };
}
const notFound = (e: unknown) => /answered 404$/.test((e as Error).message);
const isOpenTo = (countries: string[]) => (job: Pick<Raw, 'places' | 'remote'>) => (job.places ? job.places.includes('*') || job.places.some((p) => countries.includes(p)) : job.remote);
const userCountries = async (db: Db) => (await db.query<{ country: string }>('select distinct country from profiles order by 1')).map((r) => r.country);

/** The addresses a company is likely to have used: "One Acre Fund" is oneacrefund or one-acre-fund. */
export function boardNames(company: string): string[] {
  const words = company.toLowerCase().replace(/&/g, ' and ').replace(/\b(?:inc|llc|ltd|limited|gmbh|corp|plc)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  return words ? [...new Set([words.replace(/ /g, ''), words.replace(/ /g, '-')])] : [];
}

/** A link to a company's page on one of the systems we can read. */
export function readBoardLink(link: string): { on: System; board: string } | null {
  const find = (pattern: RegExp) => link.match(pattern)?.[1]?.toLowerCase();
  const greenhouse = find(/greenhouse\.io\/(?:v1\/boards\/|embed\/job_(?:board|app)\?(?:[^#]*&)?for=)?([\w-]+)/i);
  const ashby = find(/(?:jobs\.ashbyhq\.com|ashbyhq\.com\/posting-api\/job-board)\/([\w-]+)/i), lever = find(/(?:jobs\.lever\.co|api\.lever\.co\/v0\/postings)\/([\w-]+)/i);
  const workable = find(/apply\.workable\.com\/(?:api\/v1\/widget\/accounts\/)?(?!j\/|api\/)([\w-]+)/i);
  return workable ? { on: 'workable', board: workable } : greenhouse ? { on: 'greenhouse', board: greenhouse } : ashby ? { on: 'ashby', board: ashby } : lever ? { on: 'lever', board: lever } : null;
}

/** When a company names the same single country on all its other jobs, its "Remote" ones are almost always for people there. */
function onlyCountry(jobs: Pick<Raw, 'title' | 'places'>[]): string[] | null {
  const stated = jobs.map((j) => j.places ?? placesFromAdvert(j.title, '')).filter((p) => p !== null), all = new Set(stated.flat());
  return stated.length >= 3 && all.size === 1 && !all.has('*') ? [...all] : null;
}

/** Reads one employer and returns how many vacancies we kept. */
async function readEmployer(db: Db, get: Get, e: Employer, countries: string[]): Promise<number> {
  const keep = e.listed ? () => true : isOpenTo(countries);
  let raws = await fetchBoard(get, e.on, e.board, !e.listed);
  const home = e.listed ? null : / USA?$/.test(e.name) ? ['US'] : onlyCountry(raws);
  // Most companies have nothing open to our users, so the full adverts are only fetched when there's something to keep.
  if (!e.listed && SYSTEMS[e.on].jobs(e.board, true) !== SYSTEMS[e.on].jobs(e.board, false) && raws.some(keep)) raws = await fetchBoard(get, e.on, e.board, false);
  // Adverts are checked again once read, because some only say where you must live in the text.
  const listings = (await readAll(careersPage(e.name), raws.filter(keep).map((raw) => ({ ...raw, places: raw.places ?? home, company: e.name })))).filter(keep);
  await store(db, listings);
  await db.query('update employers set read_at = now(), kept = $3, countries = $4 where system = $1 and board = $2', [e.on, e.board, listings.length, countries]);
  return listings.length;
}

/** Reads employers with jobs for our users every six hours, and checks the rest once a week or when someone joins from a new country. */
export async function readEmployers(db: Db, get: Get) {
  const known = [...EMPLOYERS.map((e) => ({ ...e, listed: true })), ...STARTERS.map((e) => ({ ...e, listed: false }))];
  await db.query(
    `insert into employers (system, board, name, listed) select "on", board, name, listed from jsonb_to_recordset($1::jsonb) as x("on" text, board text, name text, listed boolean)
     on conflict (system, board) do update set listed = excluded.listed, name = excluded.name`, [JSON.stringify(known)]);
  const countries = await userCountries(db);
  const due = await db.query<Employer>(
    `select name, system as "on", board, listed from employers
     where read_at is null or read_at < now() - case when listed or kept > 0 then interval '6 hours' else interval '7 days' end or (not listed and not countries @> $1::text[])
     order by listed desc, kept desc, name`, [countries]);
  if (!due.length) return;
  let kept = 0;
  const failed: string[] = [];
  for (const e of due) {
    // One closing its board doesn't affect the others.
    try { kept += await readEmployer(db, get, e, countries); } catch (error) {
      failed.push(`${e.name}: ${(error as Error).message}`);
      // A closed page waits its turn. Anything else is probably a short outage, so it's tried again in an hour.
      if (notFound(error)) await db.query('update employers set read_at = now(), kept = 0, countries = $3 where system = $1 and board = $2', [e.on, e.board, countries]);
    }
  }
  if (failed.length) console.warn(`Jobs: skipped ${failed.join('; ')}`);
  console.log(`Jobs: ${due.length - failed.length} employers gave ${kept} jobs`);
}

const plainTitle = (title: string) => String(title).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Looks for the own job page of companies seen on the job boards, so people can apply there directly.
 * A page only counts if it lists one of the same vacancies, because two companies can share a name.
 */
export async function findEmployers(db: Db, get: Get, most = 150) {
  const companies = await db.query<{ company: string; titles: string[] }>(
    `select j.company, array_agg(distinct j.title) as titles from jobs j where j.user_id is null and j.source not like '%careers page' and j.field <> 'labelling'
     and not exists (select 1 from employers e where lower(e.name) = lower(j.company)) and not exists (select 1 from company_checks c where c.company = j.company and c.checked_at > now() - interval '30 days')
     group by j.company order by coalesce(bool_or(j.places && array['*']), false) desc, j.company limit $1`, [most]);
  const countries = await userCountries(db);
  let found = 0;
  for (const { company, titles } of companies) {
    const wanted = new Set(titles.map(plainTitle));
    let answered = true;
    for (const name of boardNames(company)) {
      const { boards, error } = await tryName(get, name, GUESS);
      const match = boards.find((b) => b.jobs.some((j) => wanted.has(plainTitle(j.title))));
      if (error) answered = false;
      if (!match) continue;
      answered = true;
      const { on, board } = match;
      try {
        // Some job boards give "ocadogroup" as the name.
        const title = company === company.toLowerCase() ? (await SYSTEMS[on].name(get, board)) || company : company;
        const added = await db.query('insert into employers (system, board, name) values ($1, $2, $3) on conflict do nothing returning 1', [on, board, title]);
        if (added.length) { found++; await readEmployer(db, get, { name: title, on, board, listed: false }, countries); }
      } catch { answered = false; }
      break;
    }
    // If a site didn't answer, look again tomorrow.
    await db.query(`insert into company_checks (company, checked_at) values ($1, now() - case when $2::boolean then interval '0' else interval '29 days' end) on conflict (company) do update set checked_at = excluded.checked_at`, [company, answered]);
  }
  if (companies.length) console.log(`Jobs: looked for ${companies.length} companies’ own pages and found ${found}`);
}

/** Adds a company someone asked for, by name or by a link to its jobs. Everyone gets its jobs. */
export async function addEmployer(db: Db, get: Get, asked: string, country: string): Promise<Added | null> {
  const link = readBoardLink(asked);
  if (!link && /\/|^www\./i.test(asked)) return null;
  const [already] = await db.query<Employer>(
    'select name, system as "on", board, listed from employers where lower(name) = lower($1) or (system = $2 and board = $3) limit 1', [asked, link?.on ?? null, link?.board ?? null]);
  const known = already ?? link;
  const boards: { on: System; board: string; jobs: { title: string }[] }[] = [];
  if (known) {
    try { boards.push({ ...known, jobs: await fetchBoard(get, known.on, known.board, true) }); } catch (e) { if (!notFound(e)) throw e; }
  } else {
    let error: PromiseRejectedResult | undefined;
    for (const name of boardNames(asked)) {
      // Someone is waiting, so one slow site doesn't hold up the others.
      const tried = await tryName(get, name, ALL, 8000);
      boards.push(...tried.boards);
      error ??= tried.error;
      if (boards.some((b) => b.jobs.length)) break;
    }
    if (error && !boards.some((b) => b.jobs.length)) throw error.reason;
  }
  // Companies that moved to another system often leave an empty page behind.
  const best = boards.find((b) => b.jobs.length) ?? boards[0];
  if (!best) return null;
  const { on, board, jobs } = best;
  let name = already?.name;
  if (!name) {
    name = ((await SYSTEMS[on].name(get, board)) || board).slice(0, 100);
    const added = await db.query('insert into employers (system, board, name) values ($1, $2, $3) on conflict do nothing returning 1', [on, board, name]);
    if (added.length) await readEmployer(db, get, { name, on, board, listed: false }, await userCountries(db));
    else name = (await db.query<{ name: string }>('select name from employers where system = $1 and board = $2', [on, board]))[0]!.name;
  }
  const [row] = await db.query<{ open: number }>(
    `select count(*)::int as open from jobs where source = $1 and (expires_at is null or expires_at > now()) and ((places is null and remote) or places && array[$2::text, '*'])`, [careersPage(name), country]);
  return { name, total: jobs.length, open: row!.open, page: SYSTEMS[on].page(board) };
}
