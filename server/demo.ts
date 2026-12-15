import type { Stage } from '../shared/types.ts';
import type { Db } from './db.ts';

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

// Made-up companies. Each entry lists the stages it went through, in order.
const SAMPLES: { company: string; role: string; kind: string; location: string; stages: Stage[]; applied?: number; followUp?: [number, string] }[] = [
  { company: 'Umoja Pay', role: 'Junior Backend Engineer', kind: 'job', location: 'Kigali', stages: ['saved', 'applied', 'interview'], applied: -19, followUp: [0, 'Send thank-you note'] },
  { company: 'Lantern Health', role: 'Software Engineering Intern', kind: 'internship', location: 'Remote', stages: ['applied'], applied: -9, followUp: [-1, 'Ask for an update'] },
  { company: 'Northgate Labs', role: 'Full-stack Developer', kind: 'job', location: 'Nairobi', stages: ['applied', 'interview', 'offer'], applied: -33, followUp: [3, 'Reply to the offer'] },
  { company: 'Baobab Logistics', role: 'Mobile Developer', kind: 'contract', location: 'Lagos', stages: ['applied'], applied: -4 },
  { company: 'Fernway', role: 'Graduate Software Engineer', kind: 'job', location: 'Remote', stages: ['applied', 'interview', 'rejected'], applied: -40 },
  { company: 'Quillstack', role: 'Frontend Engineer', kind: 'job', location: 'Remote', stages: ['applied', 'rejected'], applied: -26 },
  { company: 'Tidepool Energy', role: 'Data Engineering Intern', kind: 'internship', location: 'Kigali', stages: ['saved'], followUp: [5, 'Applications close'] },
  { company: 'Marula Software', role: 'Platform Engineer', kind: 'job', location: 'Cape Town', stages: ['saved'] },
];

// A typical final-year student, so visitors see real jobs ranked straight away.
const DEMO_SKILLS = ['JavaScript', 'TypeScript', 'Python', 'React', 'Node.js', 'PostgreSQL', 'HTML', 'CSS', 'Git', 'REST APIs'];

export async function createDemoUser(db: Db): Promise<string> {
  await db.query(`delete from users where is_demo and created_at < now() - interval '1 day'`);
  const [user] = await db.query<{ id: string }>('insert into users (is_demo) values (true) returning id');
  await db.query('insert into profiles (user_id, skills, country, level) values ($1, $2, $3, $4)', [user!.id, DEMO_SKILLS, 'RW', 'entry']);
  for (const s of SAMPLES) {
    const [app] = await db.query<{ id: string }>(
      `insert into applications (user_id, company, role, kind, location, stage, applied_on, follow_up_on, follow_up_note)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [user!.id, s.company, s.role, s.kind, s.location, s.stages.at(-1), s.applied === undefined ? null : day(s.applied), s.followUp ? day(s.followUp[0]) : null, s.followUp?.[1] ?? '']);
    for (const stage of s.stages) await db.query('insert into stage_events (application_id, stage) values ($1, $2)', [app!.id, stage]);
  }
  return user!.id;
}
