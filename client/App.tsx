import { useCallback, useEffect, useMemo, useState } from 'react';
import { dueFollowUps, goneQuiet } from '../shared/stats.ts';
import type { Application, ApplicationInput, Stage, User } from '../shared/types.ts';
import { api, ApiError } from './api.ts';
import { Auth } from './Auth.tsx';
import { Board } from './Board.tsx';
import { dueLabel, inDays, today } from './dates.ts';
import { Details } from './Details.tsx';
import { Editor } from './Editor.tsx';
import { FollowUp } from './FollowUp.tsx';
import { Jobs } from './Jobs.tsx';
import { Stats } from './Stats.tsx';

const VIEWS = { jobs: 'Find jobs', board: 'My board', skills: 'Skills gap', stats: 'Progress' };
type View = keyof typeof VIEWS;
const SHOWN_QUIET = 4;

export function App() {
  const [user, setUser] = useState<User | null>();
  const [error, setError] = useState('');

  useEffect(() => { api.me().then(setUser, (e: Error) => { setError(e.message); setUser(null); }); }, []);

  if (user === undefined) return <p className="loading">Loading…</p>;
  if (!user) return <Auth initialError={error} onUser={(u) => { setError(''); setUser(u); }} />;
  return <Tracker key={user.id} user={user} onSignedOut={(message = '') => { setError(message); setUser(null); }} />;
}

function Tracker({ user, onSignedOut }: { user: User; onSignedOut: (message?: string) => void }) {
  const [apps, setApps] = useState<Application[]>();
  const [editing, setEditing] = useState<Application | 'new' | null>(null);
  const [chasing, setChasing] = useState<Application | null>(null);
  const [reading, setReading] = useState<string>();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<View>('jobs');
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
          {(Object.keys(VIEWS) as View[]).map((v) => <button key={v} aria-pressed={view === v} onClick={() => { setError(''); setView(v); }}>{VIEWS[v]}</button>)}
        </nav>
        <span className="who">{user.isDemo ? 'Demo account' : user.email}</span>
        <button className="quiet" onClick={() => api.logout().then(() => onSignedOut(), fail)}>Sign out</button>
      </header>
      {user.isDemo && <p className="notice">The jobs are real and current. The applications on the board are made up. Change anything: this demo is deleted after a day.</p>}
      {error && <p className="error bar" role="alert">{error} {!apps && <button className="link" onClick={load}>Try again</button>}</p>}
      <main>
        {view === 'jobs' || view === 'skills' ? <Jobs view={view} onSaved={load} onError={fail} /> : !apps ? !error && <p className="loading">Loading your applications…</p> : view === 'stats' ? <Stats apps={apps} /> : (
          <>
            {due.length > 0 && (
              <section className="due" aria-labelledby="due-title">
                <h2 id="due-title">Follow up now</h2>
                <ul>{due.map((a) => (
                  <li key={a.id}>
                    <button className="due-item" onClick={() => setEditing(a)}><b>{a.followUpNote || 'Follow up'}</b><span>{a.company}, {dueLabel(a.followUpOn!, today())}</span></button>
                    <button className="done" onClick={() => void update(a, { followUpOn: null, followUpNote: '', ...(a.stage === 'applied' && { followedUpOn: today() }) })} aria-label={`Done: ${a.followUpNote || 'follow up'} for ${a.company}`}>Done</button>
                  </li>))}
                </ul>
              </section>
            )}
            {quiet.length > 0 && (
              <section className="quiet-ones" aria-labelledby="quiet-title">
                <h2 id="quiet-title">No reply yet</h2>
                <ul>{quiet.slice(0, SHOWN_QUIET).map(({ app: a, days }) => (
                  <li key={a.id}>
                    <p><button className="title" onClick={() => setEditing(a)}>{a.role}</button><span>{a.company}. {a.followedUpOn ? 'You followed up' : 'You applied'} {days} days ago</span></p>
                    <div className="actions">
                      {a.followedUpOn ? <button className="quiet" onClick={() => void update(a, { followUpOn: inDays(7), followUpNote: 'Check for a reply' })} aria-label={`Wait another week for ${a.company}`}>Wait another week</button>
                        : <button className="primary" onClick={() => setChasing(a)} aria-label={`Write a follow-up to ${a.company}`}>Write a follow-up</button>}
                      <button className={a.followedUpOn ? 'primary' : 'quiet'} onClick={() => move(a, 'no_reply')} aria-label={`Mark ${a.role} at ${a.company} as no reply`}>Mark as no reply</button>
                    </div>
                  </li>))}
                </ul>
                {quiet.length > SHOWN_QUIET && <p>And {quiet.length - SHOWN_QUIET} more. These have waited longest.</p>}
              </section>
            )}
            <div className="tools">
              <input id="search" type="search" aria-label="Search applications" placeholder="Search company, role or notes" value={search} onChange={(e) => setSearch(e.target.value)} />
              <button className="primary" onClick={() => setEditing('new')}>Add application</button>
            </div>
            {apps.length === 0
              ? <div className="empty"><h2>Add your first application</h2><p>Save one from Find jobs or add your own, then move it along as you hear back.</p></div>
              : shown.length === 0 ? <div className="empty"><p>Nothing matches “{search}”.</p><button className="link" onClick={() => setSearch('')}>Clear search</button></div>
              : <Board apps={shown} onOpen={setEditing} onMove={move} />}
          </>
        )}
      </main>
      {editing && <Editor app={editing === 'new' ? null : editing} onSave={save} onDelete={remove} onClose={() => setEditing(null)} onRead={(jobId) => { setEditing(null); setReading(jobId); }} />}
      {chasing && <FollowUp app={chasing} onClose={() => setChasing(null)} onSent={() => { void update(chasing, { followedUpOn: today() }); setChasing(null); }} />}
      {reading && <Details id={reading} onClose={() => setReading(undefined)} />}
    </>
  );
}
