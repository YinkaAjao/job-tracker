import type { Application } from './types.ts';

/** A short, polite message asking for news, for the person to adjust. */
export function followUpMessage(app: Pick<Application, 'role' | 'company' | 'appliedOn'>): { subject: string; body: string } {
  const on = app.appliedOn && new Date(`${app.appliedOn}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return {
    subject: `Following up on my application: ${app.role}`,
    body: `Hello,

I applied for the ${app.role} position at ${app.company}${on ? ` on ${on}` : ''}, and I’m writing to ask if there is any news.

I’m still very interested, and happy to send anything else that would help.

Thank you for your time,
[Your name]`,
  };
}
