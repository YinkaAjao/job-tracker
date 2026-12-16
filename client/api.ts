import type { HiddenJob, JobDetails, Matches, Profile } from '../shared/match.ts';
import type { Pasted } from '../shared/pasted.ts';
import type { Application, ApplicationInput, User } from '../shared/types.ts';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong. Try again.', res.status);
  return data as T;
}

/** What to show on the jobs page. Empty strings and false mean no limit. */
export interface Filters { elsewhere: boolean; field: string; where: string; paid: boolean; starter: boolean; posted: string; direct: boolean; q: string }

export const api = {
  me: () => call<{ user: User | null; google: boolean }>('GET', '/me'),
  signup: (email: string, password: string) => call<{ user: User }>('POST', '/signup', { email, password }).then((r) => r.user),
  login: (email: string, password: string) => call<{ user: User }>('POST', '/login', { email, password }).then((r) => r.user),
  logout: () => call<void>('POST', '/logout'),
  list: () => call<{ applications: Application[] }>('GET', '/applications').then((r) => r.applications),
  create: (input: ApplicationInput) => call<{ application: Application }>('POST', '/applications', input).then((r) => r.application),
  update: (id: string, patch: Partial<ApplicationInput>) => call<{ application: Application }>('PATCH', `/applications/${id}`, patch).then((r) => r.application),
  matches: ({ elsewhere, field, where, paid, starter, posted, direct, q }: Filters) => call<Matches>('GET', `/matches?${new URLSearchParams({ ...(elsewhere && { elsewhere: '1' }), ...(field && { field }), ...(where && { where }), ...(paid && { paid: '1' }), ...(starter && { starter: '1' }), ...(posted && { posted }), ...(direct && { direct: '1' }), ...(q && { q: q.slice(0, 100) }) })}`),
  job: (id: string) => call<{ job: JobDetails }>('GET', `/jobs/${id}`).then((r) => r.job),
  saveProfile: (profile: Profile) => call<{ profile: Profile }>('PUT', '/profile', profile).then((r) => r.profile),
  addJob: (advert: Pasted & { text: string }) => call<{ job: JobDetails }>('POST', '/jobs', advert).then((r) => r.job),
  saveJob: (id: string, stage: 'saved' | 'applied', appliedOn: string | null) => call<void>('POST', `/jobs/${id}/save`, { stage, appliedOn }),
  hideJob: (id: string) => call<void>('POST', `/jobs/${id}/hide`),
  addCompany: (company: string) => call<{ name: string; total: number; open: number; page: string }>('POST', '/companies', { company }),
  hidden: () => call<{ jobs: HiddenJob[] }>('GET', '/hidden').then((r) => r.jobs),
  unhideJob: (id: string) => call<void>('DELETE', `/jobs/${id}/hide`),
  remove: (id: string) => call<void>('DELETE', `/applications/${id}`),
};
