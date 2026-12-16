import { describe, expect, it } from 'vitest';
import { dueFollowUps, furthest, goneQuiet, perWeek, summarise, weekStart } from '../shared/stats.ts';
import type { Stage } from '../shared/types.ts';

const app = (stage: Stage, lastActiveStage: Stage | null = stage) => ({ stage, lastActiveStage });

describe('summarise', () => {
  it('counts a rejected application by how far it got', () => {
    const s = summarise([app('rejected', 'interview'), app('rejected', 'applied'), app('offer'), app('applied'), app('saved')]);
    expect(s).toMatchObject({ total: 5, applied: 4, interviews: 2, offers: 1, waiting: 1, interviewRate: 50 });
  });
  it('counts a rejection as a reply, but not silence', () => {
    const s = summarise([app('rejected', 'applied'), app('no_reply', 'applied'), app('no_reply', 'interview'), app('applied')]);
    expect(s).toMatchObject({ applied: 4, replies: 2, replyRate: 50, interviews: 1, waiting: 1 });
  });
  it('has no interview rate before anything is sent', () => {
    expect(summarise([app('saved')]).interviewRate).toBeNull();
    expect(summarise([]).interviewRate).toBeNull();
  });
  it('treats a directly logged rejection as applied', () => {
    expect(furthest(app('rejected', null))).toBe(1);
    expect(furthest(app('rejected', 'saved'))).toBe(1);
  });
});

describe('weeks', () => {
  it('starts weeks on Monday, across a year boundary', () => {
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
  });
  it('counts each application in its own week and ignores older ones', () => {
    const weeks = perWeek([{ appliedOn: '2026-12-15' }, { appliedOn: '2026-12-13' }, { appliedOn: '2025-01-01' }, { appliedOn: null }], '2026-12-16', 2);
    expect(weeks).toEqual([{ week: '2026-12-07', count: 1 }, { week: '2026-12-14', count: 1 }]);
  });
});

it('lists due follow-ups oldest first, leaving out rejected and future ones', () => {
  const a = (stage: Stage, followUpOn: string | null) => ({ stage, followUpOn });
  const due = dueFollowUps([a('applied', '2026-12-16'), a('applied', '2026-12-15'), a('interview', '2026-12-10'), a('rejected', '2026-12-01'), a('saved', null)], '2026-12-15');
  expect(due.map((d) => d.followUpOn)).toEqual(['2026-12-10', '2026-12-15']);
});

it('notices applications that have gone quiet, longest first', () => {
  const a = (over: object) => ({ stage: 'applied' as Stage, appliedOn: '2026-12-01', followUpOn: null, followedUpOn: null, ...over });
  const quiet = goneQuiet([a({ appliedOn: '2026-12-02' }), a({}), a({ appliedOn: '2026-12-03' }), a({ followUpOn: '2026-12-20' }), a({ appliedOn: '2026-11-01', followedUpOn: '2026-12-10' }), a({ stage: 'interview' }), a({ stage: 'no_reply' }), a({ appliedOn: null })], '2026-12-16');
  expect(quiet.map((q) => q.days)).toEqual([15, 14]);
});
