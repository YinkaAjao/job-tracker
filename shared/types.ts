export const STAGES = ['saved', 'applied', 'interview', 'offer', 'rejected', 'no_reply'] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  saved: 'Saved', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', no_reply: 'No reply',
};

/** Finished without an offer. */
export const isClosed = (stage: Stage) => stage === 'rejected' || stage === 'no_reply';

export const KINDS = ['job', 'internship', 'contract'] as const;
export type Kind = (typeof KINDS)[number];

/** Dates are plain YYYY-MM-DD strings, so they never shift between time zones. */
export interface Application {
  id: string;
  company: string;
  role: string;
  kind: Kind;
  location: string;
  link: string;
  notes: string;
  stage: Stage;
  appliedOn: string | null;
  followUpOn: string | null;
  followUpNote: string;
  /** When they last chased this application. */
  followedUpOn: string | null;
  /** The last stage reached before it was closed. Shows how far a closed application got. */
  lastActiveStage: Stage | null;
  createdAt: string;
  /** Set when it was saved from Find jobs and we still have the advert. */
  jobId: string | null;
}

export type ApplicationInput = Omit<Application, 'id' | 'lastActiveStage' | 'createdAt' | 'jobId'>;

/** The made-up people whose CVs visitors can try. */
export const SAMPLES = ['software', 'finance', 'marketing'] as const;
export type Sample = (typeof SAMPLES)[number];

export interface User { id: string; email: string | null; isDemo: boolean }
