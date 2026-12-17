import { isDirect } from './apply.ts';
import type { Warning } from './checks.ts';
import type { Field } from './fields.ts';
import { access, type Access, type Places } from './places.ts';
import { isGeneral, SKILL_FIELD, withImplied } from './skills.ts';
import type { Kind } from './types.ts';

type Asks = Pick<Job, 'title' | 'field' | 'skills' | 'choices' | 'level'>;

export const LEVELS = ['entry', 'mid', 'senior'] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, string> = { entry: 'Entry level', mid: 'Mid level', senior: 'Senior' };

export interface Profile {
  skills: string[]; country: string; level: Level;
  /** The kinds of work to show. Empty means all of them. */
  fields: Field[];
}

export interface Job {
  id: string; source: string; url: string; title: string; company: string; field: Field; level: Level | null; kind: Kind;
  places: Places; location: string; remote: boolean; skills: string[]; choices: string[][]; postedAt: string;
  /** Years of experience asked for, if stated. */
  years: number | null;
  asksMoney: boolean;
  /** Whether the advert says what it pays. */
  paid: boolean;
}

export interface Match extends Omit<Job, 'places' | 'skills' | 'choices'> { score: number; have: string[]; missing: string[]; access: Access }

/** Adverts from an employer's own site, where you apply directly. */
export const careersPage = (company: string) => `${company}’s careers page`;

/** The source of adverts people paste in themselves. */
export const PASTED = 'Pasted';

/** Can this person apply? If they pasted the advert themselves, we take it that they can. */
export const reach = (job: Pick<Job, 'source' | 'places' | 'remote'>, country: string): Access => (job.source === PASTED ? 'open' : access(job, country));

/** What a job card shows on top of the match itself. */
export interface Listed extends Match {
  /** Full-time, Part-time, Contract or Internship; empty if not stated. */
  type: string;
  /** Such as "$40,000–$55,000 a year"; empty if not stated. */
  salary: string;
  summary: string;
  closesAt: string | null;
  /** On the last job shown from a company: how many more it has further down. */
  more: number;
  /** Reasons to think twice before applying. */
  warnings: Warning[];
}

export interface JobDetails extends Listed {
  /** Plain text: lines starting "# " are headings and "• " are list items. */
  description: string;
  /** What the advert itself says about applying. */
  howToApply: string[];
  /** Addresses it gives for applications. */
  emails: string[];
  /** The sentence asking for money, if there is one. */
  moneyRequest: string | null;
}

export interface Gap { skill: string; jobs: number; share: number; unlocks: number }

export interface HiddenJob { id: string; title: string; company: string }

/** What the jobs page shows. */
export interface Matches {
  profile: Profile | null;
  jobs: Listed[];
  /** How many jobs passed the filters, including any beyond the ones listed. */
  total: number;
  /** Jobs you can apply for at your level or one above: what the skill gaps are based on. */
  reachable: number;
  strong: number;
  gaps: Gap[];
  /** Still collecting jobs for this country for the first time. */
  collecting: boolean;
  /** Jobs this person has hidden that are still open. */
  hidden: number;
  checkedAt: string | null;
}

/** At or above this, we call it a strong match. */
export const STRONG = 60;
/** An advert naming one or two skills tells us little, so it can't reach a high score. */
const ENOUGH_EVIDENCE = 4;
/** A job one or two levels above yours is marked down. */
const STRETCH = [1, 0.85, 0.45] as const;

/** Every requirement is a list of skills where any one will do; most lists have just one. */
const requirements = (job: Pick<Job, 'skills' | 'choices'>) => [...job.skills.map((s) => [s]), ...job.choices];

/** Kinds of work that really do share skills. */
const FAMILIES: Field[][] = [['software', 'data'], ['software', 'design'], ['data', 'finance'], ['design', 'marketing'], ['marketing', 'sales'], ['sales', 'support'], ['support', 'admin'], ['admin', 'finance'], ['admin', 'people'], ['admin', 'projects'], ['software', 'projects'], ['finance', 'legal'], ['education', 'labelling']];

/** Languages matter everywhere; other skills only in their own kind of work and the ones next to it. */
function belongs(skill: string, field: Field) {
  const home = SKILL_FIELD.get(skill);
  return !home || home === 'other' || field === 'other' || field === 'labelling' || home === field || FAMILIES.some((f) => f.includes(home) && f.includes(field));
}

function weigh(job: Pick<Job, 'title' | 'field'>, skill: string) {
  const inTitle = skill.length > 2 && job.title.toLowerCase().includes(skill.toLowerCase());
  // A passing mention from another kind of work, such as "logistics" in a software advert, counts for little.
  return (inTitle ? 2 : 1) * (isGeneral(skill) ? 0.5 : belongs(skill, job.field) || inTitle ? 1 : 0.25);
}

const levelsAbove = (job: Pick<Job, 'level'>, level: Level) => Math.max(0, LEVELS.indexOf(job.level ?? 'mid') - LEVELS.indexOf(level));

/**
 * The share of the advert's requirements you meet, marked down if the job is above your level.
 * `known` must already include implied skills.
 */
export function score(job: Asks, known: Set<string>, level: Level): number {
  let got = 0, total = 0;
  for (const anyOf of requirements(job)) {
    const weight = Math.max(...anyOf.map((s) => weigh(job, s)));
    total += weight;
    if (anyOf.some((s) => known.has(s))) got += weight;
  }
  return Math.round((got / Math.max(total, ENOUGH_EVIDENCE)) * STRETCH[levelsAbove(job, level)]! * 100);
}

/** The same for every copy of a job, whichever site it came from. */
export function jobKey({ company, title }: { company: string; title: string }): string {
  const short = title.toLowerCase().replace(/\b(?:remote|contract|global|worldwide|full[ -]?time)\b/g, '');
  return [company.toLowerCase(), short].map((t) => t.replace(/[^\p{L}\p{N}+#]/gu, '')).join('|');
}

/** The same job often appears on several boards. Keep the copy that's clearest about who can apply, or else the employer's own. */
export function dedupe(jobs: Job[], country: string): Job[] {
  const rank = (job: Job) => ({ open: 0, unstated: 2, closed: 4 })[access(job, country)] + (isDirect(job) ? 0 : 1);
  const best = new Map<string, Job>();
  for (const job of jobs) {
    const key = jobKey(job), other = best.get(key);
    if (!other || rank(job) < rank(other)) best.set(key, job);
  }
  return [...best.values()];
}

const EITHER = new Intl.ListFormat('en-GB', { type: 'disjunction' });

export function rankJobs(jobs: Job[], profile: Profile): Match[] {
  const known = withImplied(profile.skills);
  return jobs.map((job) => {
    const { places, skills, choices, ...rest } = job;
    const asks = requirements(job);
    return {
      ...rest, score: score(job, known, profile.level), access: reach(job, profile.country),
      have: [...new Set(asks.flatMap((anyOf) => anyOf.filter((s) => known.has(s))))],
      missing: asks.filter((anyOf) => !anyOf.some((s) => known.has(s))).map((anyOf) => EITHER.format(anyOf)),
    };
  }).sort((a, b) => b.score - a.score || Number(isDirect(b)) - Number(isDirect(a)) || b.postedAt.localeCompare(a.postedAt));
}

/** Takes the best jobs, but only a few from each company, so one that posts a lot doesn't fill the page. */
export function variety<T extends Pick<Job, 'company'>>(ranked: T[], most: number, each = 3): (T & { more: number })[] {
  const total = new Map<string, number>(), taken = new Map<string, number>(), out: (T & { more: number })[] = [];
  for (const { company } of ranked) total.set(company, (total.get(company) ?? 0) + 1);
  for (const job of ranked) {
    const n = (taken.get(job.company) ?? 0) + 1;
    if (n > each || out.length >= most) continue;
    taken.set(job.company, n);
    out.push({ ...job, more: n === each ? total.get(job.company)! - each : 0 });
  }
  return out;
}

/** Jobs at your level or one step above: the ones worth learning for. */
export const withinReach = (jobs: Job[], level: Level) => jobs.filter((job) => levelsAbove(job, level) <= 1);

/** For the skills you lack that come up most: how many jobs ask for each, and how many would become strong matches if you learned it. */
export function skillGaps(jobs: Job[], profile: Profile, most = 12): Gap[] {
  const known = withImplied(profile.skills);
  const wanted = new Map<string, number>(), weak = new Map<string, Job[]>();
  for (const job of jobs) {
    const unmet = new Set(requirements(job).filter((anyOf) => !anyOf.some((s) => known.has(s))).flat());
    const isWeak = unmet.size > 0 && score(job, known, profile.level) < STRONG;
    for (const s of unmet) {
      if (belongs(s, job.field)) wanted.set(s, (wanted.get(s) ?? 0) + 1);
      if (isWeak) weak.set(s, [...(weak.get(s) ?? []), job]);
    }
  }
  const common = [...wanted].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, most);
  return common.map(([skill, count]) => {
    const after = withImplied([...known, skill]);
    // Learning a skill only changes the jobs that ask for it, or for something it covers.
    const affected = new Set([...after].filter((s) => !known.has(s)).flatMap((s) => weak.get(s) ?? []));
    return { skill, jobs: count, share: Math.round((count / jobs.length) * 100), unlocks: [...affected].filter((job) => score(job, after, profile.level) >= STRONG).length };
  }).sort((a, b) => b.jobs - a.jobs || b.unlocks - a.unlocks || a.skill.localeCompare(b.skill));
}
