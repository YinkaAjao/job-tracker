export const STAGES = ['saved', 'applied', 'interview', 'offer', 'rejected'] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  saved: 'Saved', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected',
};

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
  /** The last stage reached that wasn't "rejected". Shows how far a rejected application got. */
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
