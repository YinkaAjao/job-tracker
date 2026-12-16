import { PASTED, type Job } from './match.ts';

type Advert = Pick<Job, 'source' | 'company' | 'title'>;

/** Adverts from an employer's own site, where you apply directly. */
export const isDirect = (job: Pick<Job, 'source'>) => job.source.endsWith('careers page');

/** What to do after pressing the button, so nobody gets stuck on someone else's site. */
export function applySteps(job: Advert): string[] {
  if (job.source === PASTED) return [];
  if (isDirect(job)) return [`Open ${job.company}’s own advert.`, 'Fill in the application form on that page. It’s often below the job description.', `Your application goes straight to ${job.company}.`];
  if (job.source === 'Himalayas') return [
    'Open the advert on Himalayas, a remote jobs site.',
    'If it asks, sign in or create a free Himalayas account. You can use Google.',
    `Press Apply there. Depending on the employer, you’ll fill in a form on Himalayas, send an email, or finish on ${job.company}’s own site.`,
  ];
  return [`Open the advert on ${job.source}.`, 'Press Apply there. You may be sent on to the employer’s own site.'];
}

/** A search for the same job on the employer's site, for when the job board gets in the way. */
export const findElsewhere = (job: Advert) => `https://www.google.com/search?${new URLSearchParams({ q: `"${job.company}" ${job.title} careers apply` })}`;
