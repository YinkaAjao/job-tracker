import { access, type Access, type Places } from './places.ts';
import { isGeneral, withImplied } from './skills.ts';
import type { Kind } from './types.ts';

type Asks = Pick<Job, 'title' | 'skills' | 'choices' | 'level'>;

export const LEVELS = ['entry', 'mid', 'senior'] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, string> = { entry: 'Entry level', mid: 'Mid level', senior: 'Senior' };

export interface Profile { skills: string[]; country: string; level: Level }

export interface Job {
  id: string; source: string; url: string; title: string; company: string; level: Level | null; kind: Kind;
  places: Places; location: string; remote: boolean; skills: string[]; choices: string[][]; summary: string; postedAt: string;
}

export interface Match extends Omit<Job, 'places' | 'skills' | 'choices'> { score: number; have: string[]; missing: string[]; access: Access }

export interface Gap { skill: string; jobs: number; share: number; unlocks: number }

/** What the jobs page shows. */
export interface Matches {
  profile: Profile | null;
  jobs: Match[];
  /** How many jobs passed the filters, including any beyond the ones listed. */
  total: number;
  /** Jobs you can apply for at your level or one above: what the skill gaps are based on. */
  reachable: number;
  strong: number;
  gaps: Gap[];
  /** Still collecting jobs for this country for the first time. */
  collecting: boolean;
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

function weigh(job: Pick<Job, 'title'>, skill: string) {
  const inTitle = skill.length > 2 && job.title.toLowerCase().includes(skill.toLowerCase());
  return (isGeneral(skill) ? 0.5 : 1) * (inTitle ? 2 : 1);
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

/** The same job often appears on several boards. Keep the copy that's clearest about who can apply. */
export function dedupe(jobs: Job[], country: string): Job[] {
  const rank = { open: 0, unstated: 1, closed: 2 };
  const best = new Map<string, Job>();
  for (const job of jobs) {
    const title = job.title.toLowerCase().replace(/\b(?:remote|contract|global|worldwide|full[ -]?time)\b/g, '');
    const key = [job.company.toLowerCase(), title].map((t) => t.replace(/[^\p{L}\p{N}+#]/gu, '')).join('|');
    const other = best.get(key);
    if (!other || rank[access(job, country)] < rank[access(other, country)]) best.set(key, job);
  }
  return [...best.values()];
}

export function rankJobs(jobs: Job[], profile: Profile): Match[] {
  const known = withImplied(profile.skills);
  return jobs.map((job) => {
    const { places, skills, choices, ...rest } = job;
    const asks = requirements(job);
    return {
      ...rest, score: score(job, known, profile.level), access: access(job, profile.country),
      have: [...new Set(asks.flatMap((anyOf) => anyOf.filter((s) => known.has(s))))],
      missing: asks.filter((anyOf) => !anyOf.some((s) => known.has(s))).map((anyOf) => new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(anyOf)),
    };
  }).sort((a, b) => b.score - a.score || b.postedAt.localeCompare(a.postedAt));
}

/** Jobs at your level or one step above: the ones worth learning for. */
export const withinReach = (jobs: Job[], level: Level) => jobs.filter((job) => levelsAbove(job, level) <= 1);

/** For each skill you lack: how many jobs ask for it, and how many would become strong matches if you learned it. */
export function skillGaps(jobs: Job[], profile: Profile): Gap[] {
  const known = withImplied(profile.skills);
  const wanted = new Map<string, number>();
  for (const job of jobs) {
    const unmet = requirements(job).filter((anyOf) => !anyOf.some((s) => known.has(s)));
    for (const s of new Set(unmet.flat())) wanted.set(s, (wanted.get(s) ?? 0) + 1);
  }
  const weak = jobs.filter((job) => score(job, known, profile.level) < STRONG);
  return [...wanted].map(([skill, count]) => {
    const after = withImplied([...known, skill]);
    return { skill, jobs: count, share: Math.round((count / jobs.length) * 100), unlocks: weak.filter((job) => score(job, after, profile.level) >= STRONG).length };
  }).sort((a, b) => b.jobs - a.jobs || b.unlocks - a.unlocks || a.skill.localeCompare(b.skill));
}
