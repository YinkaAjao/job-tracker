import { FIELD_IDS, type Field } from './fields.ts';
import { SKILL_GROUPS } from './skill-list.ts';

const SKILLS = FIELD_IDS.flatMap((field) => SKILL_GROUPS[field]);
const GENERAL = new Set(SKILLS.filter((s) => s.general).map((s) => s.name));
export const SKILL_NAMES = SKILLS.map((s) => s.name);
/** The kind of work a skill mostly belongs to. */
export const SKILL_FIELD = new Map(FIELD_IDS.flatMap((field) => SKILL_GROUPS[field].map((s) => [s.name, field] as const)));
export const isGeneral = (name: string) => GENERAL.has(name);

/** Knowing the first means you also know the rest. */
const IMPLIES: Record<string, string[]> = {
  TypeScript: ['JavaScript'], React: ['JavaScript'], 'React Native': ['React', 'JavaScript'], 'Next.js': ['React', 'JavaScript'], Vue: ['JavaScript'], Angular: ['TypeScript', 'JavaScript'], 'Node.js': ['JavaScript'], Express: ['Node.js', 'JavaScript'],
  Flutter: ['Dart'], Django: ['Python'], Flask: ['Python'], FastAPI: ['Python'], Laravel: ['PHP'], Spring: ['Java'], PostgreSQL: ['SQL'], MySQL: ['SQL'],
  PyTorch: ['Machine learning'], TensorFlow: ['Machine learning'], 'scikit-learn': ['Machine learning'],
  Salesforce: ['CRM'], HubSpot: ['CRM'], 'Google Ads': ['Paid advertising'], 'Meta Ads': ['Paid advertising'], ACCA: ['Accounting'], CPA: ['Accounting'], Bookkeeping: ['Accounting'], 'UI design': ['Wireframing'], 'UX design': ['Wireframing'],
  Photoshop: ['Graphic design'], Illustrator: ['Graphic design'], 'Premiere Pro': ['Video editing'], AutoCAD: ['CAD'], SolidWorks: ['CAD'], Revit: ['CAD'], Excel: ['Microsoft Office'], Tutoring: ['Teaching'], Nursing: ['Patient care'],
};

export const findSkills = (text: string) => SKILLS.filter((s) => s.find.test(text)).map((s) => s.name);

export interface Requirements {
  /** Skills asked for in their own right. */
  skills: string[];
  /** Either-or lists, such as "Java, Go or Python", where any one will do. */
  choices: string[][];
}

const GLOBAL = SKILLS.map((s) => ({ name: s.name, find: new RegExp(s.find.source, s.find.flags + 'g') }));
const JOINED = /^[^\S\n]*(?:[,/]|,?[^\S\n]*(?:and\/)?or)[^\S\n]*$/i;
const OR_SIMILAR = /^[^\S\n]*,?[^\S\n]+or (?:similar|equivalent|comparable|another|other)\b/i;
const ONE_OF = /\b(?:one|any)(?: or more)? of\b[^.\n]{0,30}$/i;

export function readRequirements(text: string): Requirements {
  const spans = GLOBAL.flatMap(({ name, find }) => [...text.matchAll(find)].map((m) => ({ name, from: m.index, to: m.index + m[0].length }))).sort((a, b) => a.from - b.from || b.to - a.to);
  const runs: (typeof spans)[] = [];
  for (const span of spans) {
    const run = runs.at(-1), last = run?.at(-1);
    if (last && span.from < last.to) continue;
    if (last && JOINED.test(text.slice(last.to, span.from))) run!.push(span); else runs.push([span]);
  }
  const alone = new Set<string>(), choices: string[][] = [];
  for (const run of runs) {
    const names = [...new Set(run.map((s) => s.name))];
    const offered = run.some((s, i) => i > 0 && /or/i.test(text.slice(run[i - 1]!.to, s.from))) || OR_SIMILAR.test(text.slice(run.at(-1)!.to, run.at(-1)!.to + 40)) || ONE_OF.test(text.slice(Math.max(0, run[0]!.from - 60), run[0]!.from));
    if (names.length > 1 && offered) choices.push(names); else for (const n of names) alone.add(n);
  }
  // A list is already settled if the advert asks for one of its skills elsewhere, or repeats it.
  const seen = new Set<string>();
  const open = choices.sort((a, b) => a.length - b.length).filter((names) => {
    const key = [...names].sort().join();
    if (names.some((n) => alone.has(n)) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { skills: SKILL_NAMES.filter((n) => alone.has(n)), choices: open };
}

export function withImplied(skills: Iterable<string>): Set<string> {
  const all = new Set(skills);
  for (const s of [...all]) for (const implied of IMPLIES[s] ?? []) all.add(implied);
  return all;
}

/** The kinds of work a set of skills points to: the strongest, and any others close behind it. */
export function suggestFields(skills: string[]): Field[] {
  const counts = new Map<Field, number>();
  for (const s of skills) {
    const field = SKILL_FIELD.get(s);
    if (field && field !== 'other' && !isGeneral(s)) counts.set(field, (counts.get(field) ?? 0) + 1);
  }
  const most = Math.max(0, ...counts.values());
  return [...counts].filter(([, n]) => n >= most / 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([field]) => field);
}
