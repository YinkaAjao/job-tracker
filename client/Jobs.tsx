import { useCallback, useEffect, useRef, useState } from 'react';
import { FIELD_IDS, FIELDS, type Field } from '../shared/fields.ts';
import { LEVEL_LABEL, PASTED, STRONG, type Listed, type Matches, type Profile } from '../shared/match.ts';
import { countryName } from '../shared/places.ts';
import { api } from './api.ts';
import { shortDate, today } from './dates.ts';
import { Details } from './Details.tsx';
import { Gaps } from './Gaps.tsx';
import { Paste } from './Paste.tsx';
import { ProfileForm } from './ProfileForm.tsx';

interface Props { view: 'jobs' | 'skills'; onSaved: () => void; onError: (e: unknown) => void }
type How = 'saved' | 'applied' | 'hidden';
const DONE: Record<How, string> = { saved: 'Saved to your board', applied: 'Added to your board as Applied', hidden: 'Hidden' };

export function Jobs({ view, onSaved, onError }: Props) {
  const [data, setData] = useState<Matches>();
  const [elsewhere, setElsewhere] = useState(false);
  const [field, setField] = useState<Field | 'all' | ''>('');
  const [where, setWhere] = useState<'' | 'remote' | 'onsite'>('');
  const [paid, setPaid] = useState(false);
  const [starter, setStarter] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [open, setOpen] = useState<Listed>();
  const [gone, setGone] = useState<{ job: Listed; how: How }>();
  const latest = useRef(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => { const timer = setTimeout(() => setSearch(typed.trim()), 300); return () => clearTimeout(timer); }, [typed]);
  const load = useCallback(async () => {
    const turn = ++latest.current;
    setLoading(true);
    try { const next = await api.matches({ elsewhere, field, where, paid, starter, q: search }); if (turn === latest.current) setData(next); } catch (e) { if (turn === latest.current) onError(e); } finally { if (turn === latest.current) setLoading(false); }
  }, [elsewhere, field, where, paid, starter, search, onError]);
  useEffect(() => { void load(); }, [load]);
  // Searching is for the list of jobs; the skills gap covers them all.
  useEffect(() => { if (view === 'skills') { setTyped(''); setSearch(''); } }, [view]);
  // The first visit from a new country takes a little while to collect.
  useEffect(() => {
    if (!data?.collecting) return;
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, [data?.collecting, load]);

  async function saveProfile(profile: Profile) {
    await api.saveProfile(profile);
    setField(''); setTyped(''); setSearch('');
    await load();
    setEditing(false);
  }
  async function dismiss(job: Listed, how: How) {
    setOpen(undefined);
    setData((d) => d && { ...d, jobs: d.jobs.filter((j) => j.id !== job.id), total: d.total - 1, strong: d.strong - (job.score >= STRONG ? 1 : 0) });
    setGone({ job, how });
    try {
      await (how === 'hidden' ? api.hideJob(job.id) : api.saveJob(job.id, how, how === 'applied' ? today() : null));
      if (how !== 'hidden') onSaved();
    } catch (e) { setGone(undefined); onError(e); await load(); }
  }
  async function undoHide(job: Listed) {
    setGone(undefined);
    try { await api.unhideJob(job.id); await load(); } catch (e) { onError(e); }
  }

  if (!data) return <p className="loading">Finding your matches…</p>;
  if (!data.profile || editing) return <ProfileForm profile={data.profile} onSave={saveProfile} onCancel={editing ? () => setEditing(false) : undefined} />;
  const { profile } = data, home = countryName(profile.country);
  const collecting = data.collecting && <p className="collecting" role="status">Collecting jobs open to {home}. More will appear over the next few minutes.</p>;
  const mine = profile.fields.length === 0 ? 'All kinds of work' : profile.fields.length === 1 ? FIELDS[profile.fields[0]!] : `My ${profile.fields.length} kinds of work`;
  const work = (
    <select aria-label="Kind of work" value={field} onChange={(e) => setField(e.target.value as typeof field)}>
      <option value="">{mine}</option>
      {profile.fields.length > 0 && <option value="all">All kinds of work</option>}
      {FIELD_IDS.map((f) => <option key={f} value={f}>{FIELDS[f]}</option>)}
    </select>);
  if (view === 'skills') return <>{collecting}<div className="filters">{work}</div><Gaps data={data} onEdit={() => setEditing(true)} /></>;

  const filtersOn = [where, starter, paid, elsewhere].filter(Boolean).length;

  return (
    <>
      <section className="summary">
        <div>
          <h2>{data.strong > 0 ? `${data.strong} strong ${data.strong === 1 ? 'match' : 'matches'} for you` : 'No strong matches yet'}</h2>
          <p>{data.total} {data.total === 1 ? 'job' : 'jobs'} {elsewhere ? 'worldwide' : `you can apply for from ${home}`}, best fit first</p>
        </div>
        <div className="actions"><button className="primary" onClick={() => setPasting(true)}>Paste a job advert</button><button className="quiet" onClick={() => setEditing(true)}>Change skills or CV</button></div>
      </section>
      {collecting}
      <div className="filters">
        <input type="search" aria-label="Search jobs" placeholder="Search job title, company, place or skill" value={typed} onChange={(e) => setTyped(e.target.value)} />
        {work}
        <button className="quiet more-filters" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>Filters{filtersOn > 0 && ` (${filtersOn} on)`}</button>
        <div className={showFilters ? 'extra open' : 'extra'}>
        <select aria-label="Remote or on site" value={where} onChange={(e) => setWhere(e.target.value as typeof where)}><option value="">Remote and on site</option><option value="remote">Remote only</option><option value="onsite">On site only</option></select>
        <label className="check" htmlFor="starter"><input id="starter" type="checkbox" checked={starter} onChange={(e) => setStarter(e.target.checked)} />Little or no experience</label>
        <label className="check" htmlFor="paid"><input id="paid" type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />Shows the pay</label>
        <label className="check" htmlFor="elsewhere"><input id="elsewhere" type="checkbox" checked={elsewhere} onChange={(e) => setElsewhere(e.target.checked)} />Include jobs that don’t accept people in {home}</label>
        </div>
      </div>
      <div role="status" className="toast">{gone && <p>{DONE[gone.how]}: {gone.job.title} {gone.how === 'hidden' && <button className="link" onClick={() => void undoHide(gone.job)}>Undo</button>}</p>}</div>
      {data.jobs.length === 0
        ? <div className="empty"><h2>No jobs to show</h2><p>{data.collecting ? 'They’re on their way.' : search || field || where || paid || starter ? 'Try another search, or turn off a filter.' : 'New jobs are collected every six hours.'}</p></div>
        : <ol className={loading ? 'jobs updating' : 'jobs'} aria-busy={loading}>{data.jobs.map((job) => <JobRow key={job.id} job={job} home={home} onOpen={() => setOpen(job)} onSave={() => void dismiss(job, 'saved')} onHide={() => void dismiss(job, 'hidden')} />)}</ol>}
      {data.total > data.jobs.length && data.jobs.length > 0 && <p className="more">Showing your best {data.jobs.length} of {data.total}. Search to narrow them down.</p>}
      <p className="more">Jobs from <a href="https://himalayas.app" target="_blank" rel="noopener">Himalayas</a>, <a href="https://jobicy.com" target="_blank" rel="noopener">Jobicy</a>, <a href="https://remoteok.com" target="_blank" rel="noopener">Remote OK</a>, <a href="https://www.arbeitnow.com" target="_blank" rel="noopener">Arbeitnow</a> and employers’ own careers pages.</p>
      {pasting && <Paste onClose={() => setPasting(false)} onAdded={(job) => { setPasting(false); setOpen(job); void load(); }} />}
      {open && <Details key={open.id} id={open.id} onClose={() => setOpen(undefined)} onSave={(stage) => void dismiss(open, stage)} />}
    </>
  );
}

const CHIPS = { have: 6, missing: 4 };

function JobRow({ job, home, onOpen, onSave, onHide }: { job: Listed; home: string; onOpen: () => void; onSave: () => void; onHide: () => void }) {
  const pasted = job.source === PASTED;
  const where = pasted ? job.location : { open: job.remote ? `Remote, open to ${home}` : `On site in ${job.location}`, unstated: 'Remote. Check which countries they accept', closed: job.location ? `${job.remote ? 'Remote' : 'On site'}: ${job.location}` : 'Location not stated' }[job.access];
  // Show some of both, so a long list of skills you have doesn't hide what's missing.
  const chips = [...job.have.slice(0, CHIPS.have).map((name) => ({ name, have: true })), ...job.missing.slice(0, CHIPS.missing).map((name) => ({ name, have: false }))];
  const rest = job.have.length + job.missing.length - chips.length;
  return (
    <li className={job.score >= STRONG ? 'job strong' : 'job'}>
      <div className="score"><b>{job.score}%</b><span>match</span></div>
      <div className="about">
        <h3><button className="title" onClick={onOpen}>{job.title}</button></h3>
        <p>{[job.company, job.type, job.level && LEVEL_LABEL[job.level], where].filter(Boolean).join(' · ')}</p>
        {job.salary && <p className="pay">{job.salary}</p>}
        {job.warnings.length > 0 && <ul className="warnings" aria-label="Check first">{job.warnings.map((w) => <li key={w.kind} className={w.kind}>{w.text}</li>)}</ul>}
        {job.summary && <p className="blurb">{job.summary}</p>}
        <ul className="skills" aria-label="Skills in the advert">
          {chips.map(({ name, have }) => <li key={name} className={have ? 'have' : undefined}>{have && <span aria-hidden="true">✓ </span>}<span className="sr">{have ? 'You have ' : 'Missing: '}</span>{name}</li>)}
          {rest > 0 && <li className="rest">and {rest} more</li>}
        </ul>
        <small>{pasted ? `You pasted this on ${shortDate(job.postedAt)}. Only you can see it.` : `Posted ${shortDate(job.postedAt)} on ${job.source}`}</small>
      </div>
      <div className="do">
        <button className="primary" onClick={onOpen} aria-label={`Details and how to apply: ${job.title} at ${job.company}`}>View and apply</button>
        <button className="quiet" onClick={onSave} aria-label={`Save ${job.title} at ${job.company} to your board`}>Save</button>
        <button className="link" onClick={onHide} aria-label={`Hide ${job.title} at ${job.company}`}>Hide</button>
      </div>
    </li>
  );
}
