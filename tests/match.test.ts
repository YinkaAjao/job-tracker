import { applySteps, findElsewhere } from '../shared/apply.ts';
import { effort, NAMED, showIt } from '../shared/effort.ts';
import { describe, expect, it } from 'vitest';
import { readField } from '../shared/fields.ts';
import { learn, LEARNING } from '../shared/learning.ts';
import { dedupe, rankJobs, score, skillGaps, type Job, type Profile, variety } from '../shared/match.ts';
import { readPasted } from '../shared/pasted.ts';
import { access, placesFromAdvert, readPlaces } from '../shared/places.ts';
import { findSkills, readRequirements, SKILL_NAMES, suggestFields, withImplied } from '../shared/skills.ts';

const job = (over: Partial<Job> = {}): Job => ({
  id: '1', source: 'Test', url: 'https://example.com', title: 'Software Engineer', company: 'Fernway', field: 'software', level: 'entry', kind: 'job', places: ['*'], location: 'Anywhere', remote: true,
  skills: ['React', 'Node.js', 'SQL', 'Docker'], choices: [], postedAt: '2026-12-01', years: null, asksMoney: false, paid: false, ...over,
});
const me: Profile = { skills: ['React', 'Node.js', 'PostgreSQL'], country: 'RW', level: 'entry', fields: [] };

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

describe('every kind of work', () => {
  const accountant = 'ACCA accountant: QuickBooks, MS Excel, month-end close, VAT returns and bank reconciliations. Excel at teamwork.';
  it('reads skills outside software', () => {
    expect(findSkills(accountant)).toEqual(['Excel', 'QuickBooks', 'Tax', 'Reconciliation', 'Month-end close', 'ACCA']);
    expect(findSkills('You excel in patient care and will manage two calendars')).toEqual(['Calendar management', 'Patient care']);
  });
  it('suggests the kind of work a CV points to', () => {
    expect(suggestFields(findSkills(accountant))).toEqual(['finance']);
    expect(suggestFields([])).toEqual([]);
  });
  it('sorts jobs by title first, then by the board’s categories', () => {
    const titles = ['Software Engineer, Sales Platform', 'Sales Engineer', 'Registered Nurse', 'Accountant', 'Social Media Manager', 'Product Designer', 'Data Entry Clerk', 'Data Analyst', 'Mechanical Engineer', 'English Teacher', 'Technical Recruiter', 'Customer Support Agent'];
    expect(titles.map((t) => readField(t))).toEqual(['software', 'sales', 'health', 'finance', 'marketing', 'design', 'admin', 'data', 'engineering', 'education', 'people', 'support']);
    expect(readField('Generalist', ['Finance-Associate'])).toBe('finance');
    expect(readField('Professional Shopper')).toBe('other');
  });
  it('keeps paid AI rating work apart from real science and law jobs', () => {
    expect(readField('Physics Expert', [], 'Help train frontier AI models')).toBe('labelling');
    expect(readField('Legal Counsel', [], 'We train AI models')).toBe('legal');
  });
});

describe('reading a pasted advert', () => {
  it('finds labelled details', () => {
    expect(readPasted('*JOB VACANCY*\n*Position:* Junior Accountant\n*Company:* Umoja Pay Ltd\nLocation: Kigali, Rwanda\nDeadline: 30th December 2026\nApply: https://umoja.example/jobs.')).toEqual(
      { title: 'Junior Accountant', company: 'Umoja Pay Ltd', location: 'Kigali, Rwanda', link: 'https://umoja.example/jobs', closesOn: '2026-12-30' });
  });
  it('finds them in ordinary sentences', () => {
    expect(readPasted('Sales Officer at Baobab Foods\nWe work in Kigali. Apply before 05/01/2027.')).toMatchObject({ title: 'Sales Officer', company: 'Baobab Foods', location: 'Kigali, Rwanda', closesOn: '2027-01-05' });
    expect(readPasted('We are hiring!\nLantern Clinic is looking for a Registered Nurse, full time.')).toMatchObject({ title: 'Registered Nurse', company: 'Lantern Clinic' });
  });
  it('leaves out what it cannot find', () => { expect(readPasted('')).toEqual({ title: '', company: '', location: '', link: '', closesOn: '' }); });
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

describe('skills from other kinds of work', () => {
  it('barely count, so a passing mention does not sink a good match', () => {
    const asks = ['React', 'Node.js', 'SQL', 'Git', 'Logistics', 'Teaching'];
    expect(score(job({ skills: asks }), withImplied([...me.skills, 'Git']), 'entry')).toBe(88);
    expect(score(job({ field: 'education', skills: ['Teaching', 'Lesson planning', 'Tutoring', 'React'] }), withImplied(['React']), 'entry')).toBe(6);
  });
  it('are not suggested as skills to learn', () => {
    expect(skillGaps([job({ skills: ['Docker', 'Logistics'] })], me).map((g) => g.skill)).toEqual(['Docker']);
  });
});

describe('skill gaps', () => {
  it('says how many jobs a new skill would turn into strong matches', () => {
    const jobs = [job({ skills: ['React', 'Docker', 'SQL', 'AWS'] }), job({ skills: ['Docker', 'Kubernetes', 'Terraform', 'AWS'] }), job({ skills: ['React', 'SQL', 'Node.js', 'PostgreSQL'] })];
    expect(skillGaps(jobs, me)[0]).toEqual({ skill: 'AWS', jobs: 2, share: 67, unlocks: 1 });
  });
});

describe('learning links', () => {
  it('offers something for every skill, over https', () => {
    for (const skill of SKILL_NAMES) {
      const { start, search } = learn(skill);
      expect(search).toHaveLength(4);
      for (const { url } of [...start, ...search]) expect(new URL(url).protocol).toBe('https:');
    }
    expect(learn('C++').search[0]!.url).toBe('https://www.coursera.org/search?query=C%2B%2B');
  });
  it('only lists skills we know', () => { expect([...Object.keys(LEARNING.BY_SKILL), ...Object.keys(LEARNING.MORE)].filter((s) => !SKILL_NAMES.includes(s))).toEqual([]); });
});

describe('who can apply', () => {
  it('reads countries, regions and "anywhere"', () => {
    expect(readPlaces('US Only')).toEqual(['US']);
    expect(readPlaces('Denmark,  Portugal,  UK')).toEqual(['DK', 'PT', 'GB']);
    expect(readPlaces('Berlin, Germany')).toEqual(['DE']);
    expect(readPlaces('EMEA')).toContain('RW');
    expect(readPlaces('Worldwide')).toEqual(['*']);
    expect(readPlaces('Homeoffice')).toBeNull();
    expect(readPlaces('Kigali')).toEqual(['RW']);
    expect(readPlaces('Goma, DRC ')).toEqual(['CD']);
    expect(readPlaces('McLean, VA')).toEqual(['US']);
    expect(readPlaces('Casablanca, MA')).toEqual(['MA']);
    expect(readPlaces('Remote: Midwest US')).toEqual(['US']);
    expect(readPlaces('United States + International')).toBeNull();
    expect(readPlaces('Remote - US Timezones')).toBeNull();
    expect(readPlaces('Munich / Remote')).toEqual(['DE']);
    expect(placesFromAdvert('Maths Tutor (Remote in US, Part-Time)', '')).toEqual(['US']);
    expect(placesFromAdvert('Engineer (Remote/Global)', '')).toEqual(['*']);
    expect(placesFromAdvert('Cyber Analyst', 'You must have an active security clearance.')).toEqual(['US']);
    expect(placesFromAdvert('Web Developer (Part-Time)', 'Join us. We offer a 401(k) to staff in the US.')).toBeNull();
    expect(readPlaces('Accra, Ghana; Kigali, Rwanda')).toEqual(['GH', 'RW']);
    expect(readPlaces('East Africa')).toContain('RW');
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
    expect(dedupe([job({ id: 'board' }), job({ id: 'employer', source: 'Fernway’s careers page' })], 'RW').map((j) => j.id)).toEqual(['employer']);
  });
});

describe('time to learn a skill', () => {
  it('has a time and a CV tip for every skill, and names no unknown ones', () => {
    for (const s of SKILL_NAMES) expect([effort(s).label, showIt(s)].every(Boolean), s).toBe(true);
    expect(NAMED.filter((s) => !SKILL_NAMES.includes(s))).toEqual([]);
    expect(NAMED.length).toBeGreaterThan(100);
  });
  it('knows a qualification takes longer than a tool', () => { expect(effort('CPA').weeks).toBeGreaterThan(effort('Excel').weeks); });
});

describe('applying', () => {
  const at = (source: string) => ({ source, company: 'Fernway & Co', title: 'Clerk' });
  it('explains each kind of site', () => {
    expect(applySteps(at('Himalayas')).join(' ')).toMatch(/free Himalayas account.*Press Apply/);
    expect(applySteps(at('Fernway & Co’s careers page')).join(' ')).toContain('straight to Fernway & Co');
    expect(applySteps(at('Remote OK'))[0]).toContain('Remote OK');
    expect(applySteps(at('Pasted'))).toEqual([]);
  });
  it('can look for the job elsewhere', () => { expect(new URL(findElsewhere(at('Himalayas'))).searchParams.get('q')).toBe('"Fernway & Co" Clerk careers apply'); });
});

it('shows a few jobs from each company and counts the rest', () => {
  const list = [...'AAAAAB'].map((company, i) => ({ company, i }));
  expect(variety(list, 10).map((j) => [j.company, j.more])).toEqual([['A', 0], ['A', 0], ['A', 2], ['B', 0]]);
  expect(variety(list, 2)).toHaveLength(2);
});
