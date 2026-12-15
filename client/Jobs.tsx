import { useCallback, useEffect, useRef, useState } from 'react';
import { LEVEL_LABEL, STRONG, type Match, type Matches, type Profile } from '../shared/match.ts';
import { countryName } from '../shared/places.ts';
import { api } from './api.ts';
import { shortDate } from './dates.ts';
import { Gaps } from './Gaps.tsx';
import { ProfileForm } from './ProfileForm.tsx';

interface Props { view: 'jobs' | 'skills'; onSaved: () => void; onError: (e: unknown) => void }

export function Jobs({ view, onSaved, onError }: Props) {
  const [data, setData] = useState<Matches>();
  const [elsewhere, setElsewhere] = useState(false);
  const [editing, setEditing] = useState(false);
  const [gone, setGone] = useState<{ job: Match; how: 'saved' | 'hidden' }>();
  const latest = useRef(0);

  const load = useCallback(async () => {
    const turn = ++latest.current;
    try { const next = await api.matches(elsewhere); if (turn === latest.current) setData(next); } catch (e) { if (turn === latest.current) onError(e); }
  }, [elsewhere, onError]);
  useEffect(() => { void load(); }, [load]);
  // The first visit from a new country takes a little while to collect.
  useEffect(() => {
    if (!data?.collecting) return;
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, [data?.collecting, load]);

  async function saveProfile(profile: Profile) {
    await api.saveProfile(profile);
    await load();
    setEditing(false);
  }
  async function dismiss(job: Match, how: 'saved' | 'hidden') {
    setData((d) => d && { ...d, jobs: d.jobs.filter((j) => j.id !== job.id), total: d.total - 1, strong: d.strong - (job.score >= STRONG ? 1 : 0) });
    setGone({ job, how });
    try {
      await (how === 'saved' ? api.saveJob(job.id) : api.hideJob(job.id));
      if (how === 'saved') onSaved();
    } catch (e) { setGone(undefined); onError(e); await load(); }
  }
  async function undoHide(job: Match) {
    setGone(undefined);
    try { await api.unhideJob(job.id); await load(); } catch (e) { onError(e); }
  }

  if (!data) return <p className="loading">Finding your matches…</p>;
  if (!data.profile || editing) return <ProfileForm profile={data.profile} onSave={saveProfile} onCancel={editing ? () => setEditing(false) : undefined} />;
  const home = countryName(data.profile.country);
  const collecting = data.collecting && <p className="collecting" role="status">Collecting jobs open to {home}. More will appear in a minute or so.</p>;
  if (view === 'skills') return <>{collecting}<Gaps data={data} onEdit={() => setEditing(true)} /></>;

  return (
    <>
      <section className="summary">
        <div>
          <h2>{data.strong > 0 ? `${data.strong} strong ${data.strong === 1 ? 'match' : 'matches'} for you` : 'No strong matches yet'}</h2>
          <p>{data.total} software jobs {elsewhere ? 'worldwide' : `you can apply for from ${home}`}, best fit first</p>
        </div>
        <button className="quiet" onClick={() => setEditing(true)}>Change skills or CV</button>
      </section>
      {collecting}
      <label className="check" htmlFor="elsewhere"><input id="elsewhere" type="checkbox" checked={elsewhere} onChange={(e) => setElsewhere(e.target.checked)} />Include jobs that don’t accept people in {home}</label>
      <div role="status" className="toast">{gone && <p>{gone.how === 'saved' ? 'Saved to your board' : 'Hidden'}: {gone.job.title} {gone.how === 'hidden' && <button className="link" onClick={() => void undoHide(gone.job)}>Undo</button>}</p>}</div>
      {data.jobs.length === 0
        ? <div className="empty"><h2>No jobs to show</h2><p>{data.collecting ? 'They’re on their way.' : 'New jobs are collected every six hours.'}</p></div>
        : <ol className="jobs">{data.jobs.map((job) => <JobRow key={job.id} job={job} home={home} onSave={() => void dismiss(job, 'saved')} onHide={() => void dismiss(job, 'hidden')} />)}</ol>}
      {data.total > data.jobs.length && data.jobs.length > 0 && <p className="more">Showing your best {data.jobs.length} of {data.total}. Save or hide some to see the next ones.</p>}
      <p className="more">Jobs from <a href="https://himalayas.app" target="_blank" rel="noopener">Himalayas</a>, <a href="https://jobicy.com" target="_blank" rel="noopener">Jobicy</a>, <a href="https://remoteok.com" target="_blank" rel="noopener">Remote OK</a> and <a href="https://www.arbeitnow.com" target="_blank" rel="noopener">Arbeitnow</a>.</p>
    </>
  );
}

function JobRow({ job, home, onSave, onHide }: { job: Match; home: string; onSave: () => void; onHide: () => void }) {
  const open = { open: job.remote ? `Remote, open to ${home}` : `On site in ${job.location}`, unstated: 'Remote. Check which countries they accept', closed: job.location ? `${job.remote ? 'Remote' : 'On site'}: ${job.location}` : 'Location not stated' }[job.access];
  return (
    <li className={job.score >= STRONG ? 'job strong' : 'job'}>
      <div className="score"><b>{job.score}%</b><span>match</span></div>
      <div className="about">
        <h3><a href={job.url} target="_blank" rel="noopener">{job.title}</a></h3>
        <p>{job.company} · {job.level ? LEVEL_LABEL[job.level] : 'Level not stated'} · {open}</p>
        <ul className="skills" aria-label="Skills in the advert">
          {job.have.map((s) => <li key={s} className="have"><span aria-hidden="true">✓ </span><span className="sr">You have </span>{s}</li>)}
          {job.missing.map((s) => <li key={s}><span className="sr">Missing: </span>{s}</li>)}
        </ul>
        <small>Posted {shortDate(job.postedAt)} on {job.source}</small>
      </div>
      <div className="do"><button className="primary" onClick={onSave} aria-label={`Save ${job.title} at ${job.company} to your board`}>Save to board</button><button className="link" onClick={onHide} aria-label={`Hide ${job.title} at ${job.company}`}>Hide</button></div>
    </li>
  );
}
