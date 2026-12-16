import type { Field } from './fields.ts';
import { SKILL_FIELD } from './skills.ts';

/**
 * Roughly how long it takes to learn enough to use a skill in a small piece of work, at about five hours a week.
 * These are our own estimates, not published figures, and the page says so. `weeks` is only used to compare skills.
 */
const EFFORT = {
  days: { label: 'A few days', weeks: 1 },
  weeks: { label: '1 to 3 weeks', weeks: 2 },
  month: { label: '1 to 2 months', weeks: 6 },
  months: { label: '3 to 6 months', weeks: 18 },
  long: { label: '6 months or more', weeks: 40 },
  years: { label: 'Often 1 to 3 years', weeks: 100 },
} as const;
export type Effort = keyof typeof EFFORT;

const BY_FIELD: Record<Field, Effort> = {
  software: 'month', data: 'month', design: 'month', marketing: 'weeks', sales: 'weeks', support: 'weeks', admin: 'weeks', finance: 'month', people: 'weeks', projects: 'weeks', education: 'month', health: 'months', legal: 'month', engineering: 'months', labelling: 'days', other: 'long',
};

/** Where a skill takes clearly more or less time than others in its kind of work. */
const EXCEPTIONS: Record<Effort, string[]> = {
  days: ['Canva', 'Data entry', 'Live chat', 'Calendar management', 'Travel booking', 'Google Workspace', 'Notion', 'First aid', 'Student assessment', 'HIPAA', 'Case management'],
  weeks: ['HTML', 'CSS', 'Git', 'SQL', 'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Firebase', 'Supabase', 'REST APIs', 'GraphQL', 'Docker', 'WordPress', 'Figma', 'Agile', 'Jest', 'Cypress', 'Playwright', 'Selenium', 'CI/CD', 'Express', 'Flask', 'FastAPI', 'Pandas', 'Power BI', 'Tableau', 'Looker', 'dbt', 'A/B testing', 'Data visualisation', 'Framer', 'Wireframing', 'Typography', 'QuickBooks', 'Xero', 'Sage', 'Reconciliation', 'Accounts payable', 'Accounts receivable', 'Payroll', 'Budgeting', 'Cash flow management', 'Lesson planning', 'Tutoring', 'Mentoring', 'Medical terminology', 'Telehealth', 'Electronic health records', 'Health and safety', 'Nutrition', 'Data protection', 'Due diligence', 'Quality control', 'Driving licence'],
  month: ['Excel', 'Salesforce', 'SAP', 'ERP', 'Supply chain', 'Business development', 'PRINCE2', 'TEFL/TESOL', 'Business analysis', 'Product management', 'Clinical research', 'CAD', 'ArcGIS/QGIS', 'Translation', 'Technical writing', 'Monitoring and evaluation', 'Environmental assessment'],
  months: ['JavaScript', 'TypeScript', 'Python', 'Java', 'Kotlin', 'C#', 'C++', 'C', 'Swift', 'Rust', 'Scala', 'iOS', 'Android', 'Kubernetes', 'Unity', 'Microservices', 'Machine learning', 'PyTorch', 'TensorFlow', 'Computer vision', 'Statistics', 'Spark', 'UX design', 'Blender', '3D modelling', 'Animation', 'Motion graphics', 'Illustration', 'Accounting', 'Financial modelling', 'Auditing', 'Tax', 'IFRS', 'GAAP', 'PMP', 'Academic research', 'Corporate law', 'Employment law'],
  long: ['Teaching', 'Litigation', 'Structural analysis', 'Clinical experience'],
  years: ['CPA', 'ACCA', 'CFA', 'Nursing', 'Pharmacy', 'Patient care'],
};
const BY_SKILL = new Map(Object.entries(EXCEPTIONS).flatMap(([effort, skills]) => skills.map((s) => [s, effort as Effort] as const)));

const fieldOf = (skill: string): Field => SKILL_FIELD.get(skill) ?? 'other';

export const effort = (skill: string) => EFFORT[BY_SKILL.get(skill) ?? BY_FIELD[fieldOf(skill)]];

/** One honest way to show the skill on a CV, for people without a job that uses it yet. */
const SHOW: Record<Field, string> = {
  software: 'Build something small with it, put the code on GitHub and link to it.',
  data: 'Answer a question with a public dataset and link to the notebook or dashboard.',
  design: 'Add one piece to your portfolio and say what problem it solved.',
  marketing: 'Use it for a small business, a club or your own page, and give the result as a number.',
  sales: 'Use it in a part-time, campus or volunteer role, and give the result as a number.',
  support: 'Use it in a part-time or volunteer role, and say how many people you helped.',
  admin: 'Use it for a club, event or small business, and say what it made easier.',
  finance: 'Prepare the real thing for a club, shop or practice company, and name what you prepared.',
  people: 'Help a club or small organisation with it, and say how many people were involved.',
  projects: 'Run a campus or community project with it, and say what was delivered and when.',
  education: 'Volunteer to teach or tutor, and say how many learners you had and what they achieved.',
  health: 'List your certificate and where you practised, with supervision.',
  legal: 'Write a short piece or help at a legal clinic, and name what you worked on.',
  engineering: 'Finish one small design or report, and include a drawing or photo.',
  labelling: 'Name the kind of content you worked on, how much of it, and any accuracy score.',
  other: 'Give your level, such as B1, and back it up with a certificate or where you’ve used it.',
};
const SHOW_SKILL: Record<string, string> = {
  AWS: 'Put a small app online with it and link to it. The Cloud Practitioner certificate helps too.',
  Azure: 'Put a small app online with it and link to it. The Azure Fundamentals certificate helps too.',
  'Google Cloud': 'Put a small app online with it and link to it.',
  Linux: 'Set up a server, host something on it and write down the steps.',
  Git: 'Link to a GitHub profile with regular, clearly described commits.',
  Docker: 'Add a Dockerfile to one of your projects, so anyone can run it with one command.',
  LLMs: 'Build a small tool that uses one, and say how you checked its answers.',
  'Machine learning': 'Train a model on a public dataset, and compare it with a simple baseline.',
  Excel: 'Build a budget or tracker someone really uses, and mention the functions you used.',
  'Driving licence': 'List the licence category, such as B.',
  Accounting: 'Keep the books for a club or small shop for a few months, and name the reports you prepared.',
};
for (const s of ['CPA', 'ACCA', 'CFA']) SHOW_SKILL[s] = `You can list it while you study, such as “${s}, in progress”, with the exams you’ve passed.`;
for (const s of ['ERP', 'SAP']) SHOW_SKILL[s] = 'Name the system and the tasks you’ve done in it, such as raising a purchase order. Say so if it was in training.';
for (const s of ['PMP', 'PRINCE2']) SHOW_SKILL[s] = 'List the certificate and the projects behind it. Check the entry requirements first.';

export const showIt = (skill: string) => SHOW_SKILL[skill] ?? SHOW[fieldOf(skill)];

/** Used to check that every skill named here is one we know. */
export const NAMED = [...BY_SKILL.keys(), ...Object.keys(SHOW_SKILL)];
