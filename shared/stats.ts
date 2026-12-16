import { isClosed, type Application, type Stage } from './types.ts';

const RANK: Record<Exclude<Stage, 'rejected' | 'no_reply'>, number> = { saved: 0, applied: 1, interview: 2, offer: 3 };

/** How far an application got: 0 saved, 1 applied, 2 interview, 3 offer. */
export function furthest(app: Pick<Application, 'stage' | 'lastActiveStage'>): number {
  const closed = isClosed(app.stage), stage = closed ? app.lastActiveStage : app.stage;
  // Logging a rejection or no reply straight away means an application was sent.
  if (!stage || stage === 'rejected' || stage === 'no_reply') return 1;
  return closed ? Math.max(1, RANK[stage]) : RANK[stage];
}

export function summarise(apps: Pick<Application, 'stage' | 'lastActiveStage'>[]) {
  const reached = (rank: number) => apps.filter((a) => furthest(a) >= rank).length;
  const applied = reached(1);
  const interviews = reached(2);
  // A rejection is a reply too.
  const replies = apps.filter((a) => furthest(a) >= 2 || a.stage === 'rejected').length;
  return {
    total: apps.length,
    applied,
    replies,
    interviews,
    offers: reached(3),
    waiting: apps.filter((a) => a.stage === 'applied').length,
    replyRate: applied ? Math.round((replies / applied) * 100) : null,
    interviewRate: applied ? Math.round((interviews / applied) * 100) : null,
  };
}

const DAY = 86_400_000;
const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The Monday of the week a date falls in. */
export function weekStart(date: string): string {
  const ms = toUtc(date);
  return toDate(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY);
}

/** Applications sent in each of the last `weeks` weeks, oldest first. */
export function perWeek(apps: Pick<Application, 'appliedOn'>[], today: string, weeks = 8) {
  const current = toUtc(weekStart(today));
  return Array.from({ length: weeks }, (_, i) => {
    const week = toDate(current - (weeks - 1 - i) * 7 * DAY);
    return { week, count: apps.filter((a) => a.appliedOn && weekStart(a.appliedOn) === week).length };
  });
}

/** Open applications with a follow-up due today or earlier, oldest first. */
export function dueFollowUps<T extends Pick<Application, 'stage' | 'followUpOn'>>(apps: T[], today: string): T[] {
  return apps
    .filter((a) => a.followUpOn && a.followUpOn <= today && !isClosed(a.stage))
    .sort((a, b) => a.followUpOn!.localeCompare(b.followUpOn!));
}

/** Two weeks without news is long enough to ask. */
const QUIET_DAYS = 14;

/** Applications that have gone quiet, longest wait first. Ones with a reminder already set are left alone. */
export function goneQuiet<T extends Pick<Application, 'stage' | 'appliedOn' | 'followUpOn' | 'followedUpOn'>>(apps: T[], today: string): { app: T; days: number }[] {
  return apps
    .filter((a) => a.stage === 'applied' && !a.followUpOn && (a.followedUpOn ?? a.appliedOn))
    .map((app) => ({ app, days: Math.round((toUtc(today) - toUtc((app.followedUpOn ?? app.appliedOn)!)) / DAY) }))
    .filter(({ days }) => days >= QUIET_DAYS)
    .sort((a, b) => b.days - a.days);
}
