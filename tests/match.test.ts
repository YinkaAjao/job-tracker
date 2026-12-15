import { describe, expect, it } from 'vitest';
import { dedupe, rankJobs, score, skillGaps, type Job, type Profile } from '../shared/match.ts';
import { access, readPlaces } from '../shared/places.ts';
import { findSkills, readRequirements, withImplied } from '../shared/skills.ts';

const job = (over: Partial<Job> = {}): Job => ({
  id: '1', source: 'Test', url: 'https://example.com', title: 'Software Engineer', company: 'Fernway', level: 'entry', kind: 'job', places: ['*'], location: 'Anywhere', remote: true,
  skills: ['React', 'Node.js', 'SQL', 'Docker'], choices: [], summary: '', postedAt: '2026-12-01', ...over,
});
const me: Profile = { skills: ['React', 'Node.js', 'PostgreSQL'], country: 'RW', level: 'entry' };

describe('finding skills', () => {
  it('reads common spellings', () => {
    expect(findSkills('ReactJS, NodeJS, Postgres, k8s, C#, C++, .NET Core, Python3 and CI / CD')).toEqual(['Python', 'C#', 'C++', 'React', 'Node.js', '.NET', 'PostgreSQL', 'Kubernetes', 'CI/CD']);
  });
  it('is not fooled by everyday words', () => {
    expect(findSkills('Go to our site to react quickly. We raised a Series C, so express your interest, R&D is swift, and you will go-to-market this spring.')).toEqual(['React']);
    expect(findSkills('We want you to go the extra mile. Our Java-free JavaScripting cafe.')).toEqual([]);
  });
  it('finds Go, C and R when they are languages', () => {
    expect(findSkills('Python, Go, or Rust')).toContain('Go');
    expect(findSkills('Rust, Java or Go.')).toContain('Go');
    expect(findSkills('C/C++ and Python, R')).toEqual(['Python', 'C++', 'C', 'R']);
  });
  it('keeps React Native separate from React', () => { expect(findSkills('React Native apps')).toEqual(['React Native']); });
});

describe('either-or lists', () => {
  it('treats "A, B or C" as one requirement', () => {
    expect(readRequirements('Strong in at least one of Python, TypeScript, Go, Rust, Java or C++. You know Docker.')).toEqual({ skills: ['Docker'], choices: [['Python', 'TypeScript', 'Go', 'Rust', 'Java', 'C++']] });
    expect(readRequirements('Backend experience in Java, Node.js, Go or similar').choices).toEqual([['Java', 'Node.js', 'Go']]);
  });
  it('treats "A, B and C" as separate requirements', () => {
    expect(readRequirements('Python, SQL and Docker')).toEqual({ skills: ['Python', 'SQL', 'Docker'], choices: [] });
  });
  it('drops the list when one of its skills is required elsewhere', () => {
    expect(readRequirements('Java or Kotlin.\nFive years of Kotlin.')).toEqual({ skills: ['Kotlin'], choices: [] });
  });
});

describe('scoring', () => {
  const known = withImplied(me.skills);
  it('counts implied skills: PostgreSQL covers SQL', () => { expect(score(job(), known, 'entry')).toBe(75); });
  it('is satisfied by any one skill from a list', () => {
    expect(score(job({ skills: ['React', 'SQL', 'Docker'], choices: [['Java', 'Node.js']] }), known, 'entry')).toBe(75);
  });
  it('marks down jobs above your level, not below it', () => {
    expect(score(job({ level: 'senior' }), known, 'entry')).toBe(34);
    expect(score(job({ level: 'entry' }), known, 'senior')).toBe(75);
  });
  it("won't call an advert naming one skill a strong match", () => { expect(score(job({ skills: ['React'] }), known, 'entry')).toBe(25); });
  it('shows what you have and what is missing', () => {
    const [best] = rankJobs([job({ choices: [['Java', 'Go']] })], me);
    expect(best).toMatchObject({ have: ['React', 'Node.js', 'SQL'], missing: ['Docker', 'Java or Go'], access: 'open' });
  });
});

describe('skill gaps', () => {
  it('says how many jobs a new skill would turn into strong matches', () => {
    const jobs = [job({ skills: ['React', 'Docker', 'SQL', 'AWS'] }), job({ skills: ['Docker', 'Kubernetes', 'Terraform', 'AWS'] }), job({ skills: ['React', 'SQL', 'Node.js', 'PostgreSQL'] })];
    expect(skillGaps(jobs, me)[0]).toEqual({ skill: 'AWS', jobs: 2, share: 67, unlocks: 1 });
  });
});

describe('who can apply', () => {
  it('reads countries, regions and "anywhere"', () => {
    expect(readPlaces('US Only')).toEqual(['US']);
    expect(readPlaces('Denmark,  Portugal,  UK')).toEqual(['DK', 'PT', 'GB']);
    expect(readPlaces('Berlin, Germany')).toEqual(['DE']);
    expect(readPlaces('EMEA')).toContain('RW');
    expect(readPlaces('Worldwide')).toEqual(['*']);
    expect(readPlaces('Homeoffice')).toBeNull();
  });
  it('decides from where you live', () => {
    expect(access({ places: ['*'], remote: true }, 'RW')).toBe('open');
    expect(access({ places: ['US'], remote: true }, 'RW')).toBe('closed');
    expect(access({ places: null, remote: true }, 'RW')).toBe('unstated');
    expect(access({ places: ['RW'], remote: false }, 'RW')).toBe('open');
    expect(access({ places: null, remote: false }, 'RW')).toBe('closed');
  });
  it('keeps the copy of a repeated job that you can apply for', () => {
    const kept = dedupe([job({ id: 'us', places: ['US'] }), job({ id: 'any', title: 'Software Engineer | Remote - Contract' })], 'RW');
    expect(kept.map((j) => j.id)).toEqual(['any']);
  });
});
