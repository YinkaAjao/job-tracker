import { useCallback, useEffect, useMemo, useState } from 'react';
import { dueFollowUps, goneQuiet } from '../shared/stats.ts';
import type { Application, ApplicationInput, Stage, User } from '../shared/types.ts';
import { api, ApiError } from './api.ts';
import { Auth } from './Auth.tsx';
import { Board } from './Board.tsx';
import { dueLabel, inDays, today } from './dates.ts';
import { Editor } from './Editor.tsx';
import { FollowUp } from './FollowUp.tsx';
import { Guide, guideSeen, type Page } from './Guide.tsx';
import { Icon, type IconName } from './icons.tsx';
import { Jobs } from './Jobs.tsx';
import { JobSheet } from './JobView.tsx';
import { Stats } from './Stats.tsx';

const VIEWS = { jobs: 'Jobs', board: 'Board', skills: 'Skills', stats: 'Progress' } satisfies Partial<Record<IconName, string>>;
type View = keyof typeof VIEWS;
const SHOWN_QUIET = 4;

/** What happened at Google, passed back in the address. */
const SIGN_IN: Record<string, string> = {
  failed: 'Google sign-in didn’t work. Try again, or use your email and password.',
  linked: 'Your account now uses Google to sign in. Your old password no longer works.',
};
const returned = SIGN_IN[new URLSearchParams(location.search).get('signin') ?? ''] ?? '';
if (returned) history.replaceState(null, '', location.pathname);

export function App() {
  const [user, setUser] = useState<User | null>();
  const [google, setGoogle] = useState(false);
  const [error, setError] = useState(returned);

  useEffect(() => { api.me().then((me) => { setGoogle(me.google); setUser(me.user); }, (e: Error) => { setError(e.message); setUser(null); }); }, []);

  if (user === undefined) return <p className="loading">Loading…</p>;
  if (!user) return <Auth initialError={error} google={google} onUser={(u) => { setError(''); setUser(u); }} />;
  return <Tracker key={user.id} user={user} welcome={returned} onSignedOut={(message = '') => { setError(message); setUser(null); }} />;
}

function Tracker({ user, welcome, onSignedOut }: { user: User; welcome: string; onSignedOut: (message?: string) => void }) {
  const [apps, setApps] = useState<Application[]>();
  const [editing, setEditing] = useState<Application | 'new' | null>(null);
  const [chasing, setChasing] = useState<Application | null>(null);
  const [reading, setReading] = useState<string>();
  const [notice, setNotice] = useState(welcome);
  const [search, setSearch] = useState('');
  const [view, setView] = useState<View>('jobs');
  // Jobs says which of its pages is ready to be explained. The others are ready once the applications have loaded.
  const [jobsPage, setJobsPage] = useState<Page | null>(null);
  const page = view === 'jobs' || view === 'skills' ? jobsPage : apps ? view : null;
  const [asked, setAsked] = useState(false);
  const [dismissed, setDismissed] = useState<Page[]>([]);
  const guiding = page !== null && (asked || (page !== 'profile' && !(apps?.length === 0 && (page === 'board' || page === 'stats')) && !dismissed.includes(page) && !guideSeen(page, user.id)));
  const [error, setError] = useState('');

  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) onSignedOut('Your session ended. Sign in again.');
    else setError((e as Error).message);
  }, [onSignedOut]);

  const load = useCallback(() => { setError(''); api.list().then(setApps, fail); }, [fail]);
  // Load once per signed-in user; Tracker is remounted when the user changes.
  useEffect(load, []);

  const replace = (next: Application) => setApps((all) => all?.map((a) => (a.id === next.id ? next : a)));

  async function update(app: Application, patch: Partial<ApplicationInput>) {
    setError('');
    replace({ ...app, ...patch });
    try { replace(await api.update(app.id, patch)); } catch (e) { replace(app); fail(e); }
  }

  function move(app: Application, stage: Stage) {
    if (stage === app.stage) return;
    const sent = stage === 'applied' || stage === 'interview' || stage === 'offer';
    void update(app, { stage, ...(sent && !app.appliedOn ? { appliedOn: today() } : {}) });
  }

  async function save(input: ApplicationInput) {
    if (editing === 'new') {
      const created = await api.create(input);
      setApps((all) => [created, ...(all ?? [])]);
    } else if (editing) {
      replace(await api.update(editing.id, input));
    }
    setEditing(null);
  }

  async function remove(app: Application) {
    await api.remove(app.id);
    setApps((all) => all?.filter((a) => a.id !== app.id));
    setEditing(null);
  }

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (apps ?? []).filter((a) => !q || [a.company, a.role, a.location, a.notes].some((t) => t.toLowerCase().includes(q)));
  }, [apps, search]);
  const due = useMemo(() => dueFollowUps(apps ?? [], today()), [apps]);
  const quiet = useMemo(() => goneQuiet(apps ?? [], today()), [apps]);

  return (
    <>
      <header className="top">
        <h1>AkaziFit</h1>
        <nav aria-label="Views">
          {(Object.keys(VIEWS) as View[]).map((v) => <button key={v} aria-pressed={view === v} data-guide={view === v ? 'page' : undefined} onClick={() => { setError(''); setAsked(false); setView(v); }}><Icon name={v} size={20} />{VIEWS[v]}</button>)}
        </nav>
        <span className="who">{user.email}</span>
        <button onClick={() => setAsked(true)}><Icon name="help" size={20} />Guide</button>
        <button onClick={() => api.logout().then(() => onSignedOut(), fail)}>Sign out</button>
      </header>
      {notice && <p className="notice" role="status">{notice} <button className="link" onClick={() => setNotice('')}>OK</button></p>}
      {error && <p className="error bar" role="alert">{error} {!apps && <button className="link" onClick={load}>Try again</button>}</p>}
      <main>
        {view === 'jobs' || view === 'skills' ? <Jobs view={view} onSaved={load} onError={fail} onPage={setJobsPage} /> : !apps ? !error && <p className="loading">Loading your applications…</p> : view === 'stats' ? <Stats apps={apps} /> : (
          <>
            {due.length + quiet.length > 0 && (
              <section className="todo" data-guide="todo" aria-labelledby="todo-title">
                <h2 id="todo-title">To do now</h2>
                <ul>
                  {due.map((a) => (
                    <li key={a.id}>
                      <p><b>{a.followUpNote || 'Follow up'}</b><span><button className="link" onClick={() => setEditing(a)}>{a.role}</button> at {a.company}, {dueLabel(a.followUpOn!, today())}</span></p>
                      <div className="actions"><button className="primary" onClick={() => void update(a, { followUpOn: null, followUpNote: '', ...(a.stage === 'applied' && { followedUpOn: today() }) })} aria-label={`Done: ${a.followUpNote || 'follow up'} for ${a.company}`}>Done</button></div>
                    </li>))}
                  {quiet.slice(0, SHOWN_QUIET).map(({ app: a, days }) => (
                    <li key={a.id}>
                      <p><b>No reply for {days} days</b><span><button className="link" onClick={() => setEditing(a)}>{a.role}</button> at {a.company}{a.followedUpOn && ', since you followed up'}</span></p>
                      <div className="actions">
                        <button className="quiet" onClick={() => move(a, 'no_reply')} aria-label={`Close ${a.role} at ${a.company} as no reply`}>Close as no reply</button>
                        {a.followedUpOn ? <button className="primary" onClick={() => void update(a, { followUpOn: inDays(7), followUpNote: 'Check for a reply' })} aria-label={`Wait another week for ${a.company}`}>Wait another week</button>
                          : <button className="primary" onClick={() => setChasing(a)} aria-label={`Write a follow-up to ${a.company}`}>Write a follow-up</button>}
                      </div>
                    </li>))}
                </ul>
                {quiet.length > SHOWN_QUIET && <p>{quiet.length - SHOWN_QUIET} more without a reply. These have waited longest.</p>}
              </section>
            )}
            <div className="tools">
              <input id="search" type="search" aria-label="Search applications" placeholder="Search company, role or notes" value={search} onChange={(e) => setSearch(e.target.value)} />
              <button className="primary" data-guide="add" onClick={() => setEditing('new')}>Add application</button>
            </div>
            {apps.length === 0
              ? <div className="empty"><h2>Add your first application</h2><p>Save one from Jobs or add your own, then move it along as you hear back.</p></div>
              : shown.length === 0 ? <div className="empty"><p>Nothing matches “{search}”.</p><button className="link" onClick={() => setSearch('')}>Clear search</button></div>
              : <><Board apps={shown} onOpen={setEditing} onMove={move} /><p className="more">Open a card to change its stage, or drag it to another column.</p></>}
          </>
        )}
      </main>
      {editing && <Editor app={editing === 'new' ? null : editing} onSave={save} onDelete={remove} onClose={() => setEditing(null)} onRead={(jobId) => { setEditing(null); setReading(jobId); }} />}
      {chasing && <FollowUp app={chasing} onClose={() => setChasing(null)} onSent={() => { void update(chasing, { followedUpOn: today() }); setChasing(null); }} />}
      {reading && <JobSheet id={reading} onClose={() => setReading(undefined)} />}
      {guiding && !editing && !chasing && !reading && <Guide key={page} page={page} who={user.id} onClose={() => { setAsked(false); setDismissed([...dismissed, page]); }} />}
    </>
  );
}
