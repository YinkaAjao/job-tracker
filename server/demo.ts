import type { Field } from '../shared/fields.ts';
import type { Sample, Stage } from '../shared/types.ts';
import type { Db } from './db.ts';

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

// Made-up companies. Each entry lists the stages it went through, in order.
const BOARD: { company: string; kind: string; location: string; stages: Stage[]; applied?: number; followUp?: [number, string] }[] = [
  { company: 'Umoja Pay', kind: 'job', location: 'Kigali', stages: ['saved', 'applied', 'interview'], applied: -19, followUp: [0, 'Send thank-you note'] },
  { company: 'Lantern Health', kind: 'internship', location: 'Remote', stages: ['applied'], applied: -9, followUp: [-1, 'Ask for an update'] },
  { company: 'Northgate Labs', kind: 'job', location: 'Nairobi', stages: ['applied', 'interview', 'offer'], applied: -33, followUp: [3, 'Reply to the offer'] },
  { company: 'Baobab Logistics', kind: 'contract', location: 'Lagos', stages: ['applied'], applied: -17 },
  { company: 'Fernway', kind: 'job', location: 'Remote', stages: ['applied', 'interview', 'rejected'], applied: -40 },
  { company: 'Quillstack', kind: 'job', location: 'Remote', stages: ['applied', 'no_reply'], applied: -44 },
  { company: 'Tidepool Energy', kind: 'internship', location: 'Kigali', stages: ['saved'], followUp: [5, 'Applications close'] },
  { company: 'Marula Group', kind: 'job', location: 'Cape Town', stages: ['saved'] },
];

/** Typical people starting out, so visitors see real jobs ranked straight away. Roles line up with the board above. */
const PEOPLE: Record<Sample, { skills: string[]; fields: Field[]; roles: string[] }> = {
  software: {
    skills: ['JavaScript', 'TypeScript', 'Python', 'React', 'Node.js', 'PostgreSQL', 'HTML', 'CSS', 'Git', 'REST APIs', 'English'], fields: ['software', 'data'],
    roles: ['Junior Backend Engineer', 'Software Engineering Intern', 'Full-stack Developer', 'Mobile Developer', 'Graduate Software Engineer', 'Frontend Engineer', 'Data Engineering Intern', 'Platform Engineer'],
  },
  finance: {
    skills: ['Accounting', 'Bookkeeping', 'QuickBooks', 'Excel', 'Financial reporting', 'Reconciliation', 'Accounts payable', 'Accounts receivable', 'Tax', 'Payroll', 'Data entry', 'English', 'French'], fields: ['finance', 'admin'],
    roles: ['Junior Accountant', 'Finance Intern', 'Accounts Payable Officer', 'Bookkeeper', 'Graduate Auditor', 'Payroll Assistant', 'Accounting Intern', 'Finance Assistant'],
  },
  marketing: {
    skills: ['Social media', 'Content marketing', 'Copywriting', 'Writing and editing', 'SEO', 'Email marketing', 'Canva', 'Google Analytics', 'Digital marketing', 'Campaign management', 'Customer service', 'English', 'French'], fields: ['marketing', 'support'],
    roles: ['Social Media Officer', 'Marketing Intern', 'Content Writer', 'Email Marketer', 'Graduate Marketing Associate', 'SEO Assistant', 'Communications Intern', 'Customer Support Agent'],
  },
};

export async function createDemoUser(db: Db, sample: Sample): Promise<string> {
  const { skills, fields, roles } = PEOPLE[sample];
  await db.query(`delete from users where is_demo and created_at < now() - interval '1 day'`);
  const [user] = await db.query<{ id: string }>('insert into users (is_demo) values (true) returning id');
  await db.query('insert into profiles (user_id, skills, country, level, fields) values ($1, $2, $3, $4, $5)', [user!.id, skills, 'RW', 'entry', fields]);
  for (const [i, s] of BOARD.entries()) {
    const [app] = await db.query<{ id: string }>(
      `insert into applications (user_id, company, role, kind, location, stage, applied_on, follow_up_on, follow_up_note)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [user!.id, s.company, roles[i], s.kind, s.location, s.stages.at(-1), s.applied === undefined ? null : day(s.applied), s.followUp ? day(s.followUp[0]) : null, s.followUp?.[1] ?? '']);
    for (const stage of s.stages) await db.query('insert into stage_events (application_id, stage) values ($1, $2)', [app!.id, stage]);
  }
  return user!.id;
}
