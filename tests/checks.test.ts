import { describe, expect, it } from 'vitest';
import { isStarter, moneyRequest, warnings, yearsAsked } from '../shared/checks.ts';
import { followUpMessage } from '../shared/followup.ts';

describe('years of experience', () => {
  it('reads the usual ways of asking', () => {
    const asked = ['3+ years of relevant experience', 'At least three (3) years working experience', '5+ years in accounting', 'Minimum 2 years in a similar role', '0–2 years of experience', 'Experience: 4 years', 'No prior experience needed.'];
    expect(asked.map(yearsAsked)).toEqual([3, 3, 5, 2, 0, 4, 0]);
  });
  it('is not fooled by other numbers', () => {
    const other = ['Trusted for over 40 years', 'You must be 18+ years old', 'A company with 18 years of experience', 'Prior AI experience is not required', 'Kigali office'];
    expect(other.map(yearsAsked)).toEqual([null, null, null, null, null]);
  });
});

describe('requests for money', () => {
  it('finds them', () => {
    for (const text of [
      'Great pay! Applicants must pay a registration fee before the interview.',
      'Registration fee: 5,000 RWF',
      'Kindly send the refundable training fee to this number.',
      'Processing fee of Ksh 4,500 applies.',
      'Pay $20 to secure your place.',
    ]) expect(moneyRequest(text), text).not.toBeNull();
    expect(moneyRequest('We are hiring.\nYou will pay a training fee of $30.')).toBe('You will pay a training fee of $30.');
  });
  it('leaves honest adverts alone', () => {
    for (const text of [
      'There is no fee to apply.',
      'We will never ask you to pay a registration fee.',
      'Beware of scams: we do not charge candidates an application fee.',
      'Collect application fees from students and issue receipts.',
      'Compensation: freelance contract fee, negotiable.',
      'You will send invoices and track the deposit for each client.',
    ]) expect(moneyRequest(text), text).toBeNull();
  });
});

describe('warnings', () => {
  const job = { source: 'Himalayas', level: 'entry' as const, years: null, asksMoney: false, postedAt: '2026-12-01' };
  const kinds = (over: object, level: 'entry' | 'mid' = 'entry') => warnings({ ...job, ...over }, level, '2026-12-16').map((w) => w.kind);
  it('says nothing about an ordinary advert', () => { expect(kinds({})).toEqual([]); });
  it('flags money, experience and age', () => {
    expect(kinds({ asksMoney: true, years: 4, postedAt: '2026-09-01' })).toEqual(['money', 'experience', 'old']);
  });
  it('only mentions experience to people it affects', () => {
    expect(kinds({ level: 'mid', years: 3 })).toEqual(['experience']);
    expect(kinds({ level: 'mid', years: 3 }, 'mid')).toEqual([]);
    expect(kinds({ level: 'entry', years: 3 }, 'mid')).toEqual(['experience']);
  });
  it('does not date a pasted advert by when it was pasted', () => { expect(kinds({ source: 'Pasted', postedAt: '2026-09-01' })).toEqual([]); });
  it('knows which jobs suit a beginner', () => {
    expect([{ level: 'entry' as const, years: null }, { level: 'entry' as const, years: 3 }, { level: null, years: null }].map(isStarter)).toEqual([true, false, false]);
  });
});

it('writes a follow-up with the date, if there is one', () => {
  const app = { role: 'Accounts Assistant', company: 'Imbuto Traders', appliedOn: '2026-12-01' };
  expect(followUpMessage(app).body).toContain('Accounts Assistant position at Imbuto Traders on 1 December,');
  expect(followUpMessage({ ...app, appliedOn: null }).body).toContain('at Imbuto Traders, and');
});
