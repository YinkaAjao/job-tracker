import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { FIELD_IDS, FIELDS, type Field } from '../shared/fields.ts';
import { isDirect } from '../shared/apply.ts';
import { LEVEL_LABEL, PASTED, STRONG, type Listed, type Matches, type Profile } from '../shared/match.ts';
import { countryName } from '../shared/places.ts';
import { AddCompany } from './AddCompany.tsx';
import { api } from './api.ts';
import { shortDate, today } from './dates.ts';
import { Gaps } from './Gaps.tsx';
import type { Page } from './Guide.tsx';
import { Hidden } from './Hidden.tsx';
import { Icon } from './icons.tsx';
import { JobSheet, JobView } from './JobView.tsx';
import { Paste } from './Paste.tsx';
import { ProfileForm } from './ProfileForm.tsx';

interface Props { view: 'jobs' | 'skills'; onSaved: () => void; onError: (e: unknown) => void; /** Which page is showing, once there's something on it. */ onPage: (page: Page | null) => void }
type How = 'saved' | 'applied' | 'hidden';
const DONE: Record<How, string> = { saved: 'Saved to your board', applied: 'On your board as Applied', hidden: 'Hidden' };

// Wide enough to show the list and the job side by side. Matches the breakpoint in styles.css.
const wide = matchMedia('(min-width: 1000px)');
const useWide = () => useSyncExternalStore((tell) => { wide.addEventListener('change', tell); return () => wide.removeEventListener('change', tell); }, () => wide.matches);

export function Jobs({ view, onSaved, onError, onPage }: Props) {
  const [data, setData] = useState<Matches>();
  const [elsewhere, setElsewhere] = useState(false);
  const [field, setField] = useState<Field | 'all' | ''>('');
  const [where, setWhere] = useState<'' | 'remote' | 'onsite'>('');
  const [paid, setPaid] = useState(false);
  const [starter, setStarter] = useState(false);
  const [posted, setPosted] = useState('');
  const [direct, setDirect] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(false);
  const [pasting, setPasting] = useState(false);
  /** What the add-a-company box starts with, while it's open. */
  const [adding, setAdding] = useState<string>();
  const [showHidden, setShowHidden] = useState(false);
  const [open, setOpen] = useState<string>();
  // Beside the list, the best match opens by itself until someone closes it.
  const [closed, setClosed] = useState(false);
  const [gone, setGone] = useState<{ id: string; title: string; how: How }>();
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);
  const isWide = useWide();

  useEffect(() => { const timer = setTimeout(() => setSearch(typed.trim()), 300); return () => clearTimeout(timer); }, [typed]);
  const load = useCallback(async () => {
    const turn = ++latest.current;
    setLoading(true);
    try { const next = await api.matches({ elsewhere, field, where, paid, starter, posted, direct, q: search }); if (turn === latest.current) setData(next); } catch (e) { if (turn === latest.current) onError(e); } finally { if (turn === latest.current) setLoading(false); }
  }, [elsewhere, field, where, paid, starter, posted, direct, search, onError]);
  useEffect(() => { void load(); }, [load]);
  // A new search or filter starts from its own best match.
  useEffect(() => { setOpen(undefined); }, [elsewhere, field, where, paid, starter, posted, direct, search]);
  // Searching is for the list of jobs; the skills gap covers them all.
  useEffect(() => { if (view === 'skills') { setTyped(''); setSearch(''); } }, [view]);
  // The first visit from a new country takes a little while to collect.
  useEffect(() => {
    if (!data?.collecting) return;
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, [data?.collecting, load]);
  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setGone(undefined), 8000);
    return () => clearTimeout(timer);
  }, [gone]);
  const page = !data ? null : !data.profile || editing ? 'profile' : view === 'skills' ? (data.gaps.length ? 'skills' : null) : data.jobs.length ? 'jobs' : null;
  useEffect(() => { onPage(page); return () => onPage(null); }, [page, onPage]);

  async function saveProfile(profile: Profile) {
    await api.saveProfile(profile);
    setField(''); setTyped(''); setSearch(''); setOpen(undefined);
    await load();
    setEditing(false);
  }
  async function dismiss(id: string, how: How) {
    const at = data!.jobs.findIndex((j) => j.id === id), job = data!.jobs[at];
    // Move on to the next job, so working through the list takes one click each.
    setOpen(isWide ? (data!.jobs[at + 1] ?? data!.jobs[at - 1])?.id : undefined);
    if (job) setData((d) => d && { ...d, jobs: d.jobs.filter((j) => j.id !== id), total: d.total - 1, strong: d.strong - (job.score >= STRONG ? 1 : 0), hidden: d.hidden + (how === 'hidden' ? 1 : 0) });
    setGone({ id, title: job?.title ?? 'Job', how });
    try {
      await (how === 'hidden' ? api.hideJob(id) : api.saveJob(id, how, how === 'applied' ? today() : null));
      if (how !== 'hidden') onSaved();
    } catch (e) { setGone(undefined); onError(e); await load(); }
  }
  async function undoHide(id: string) {
    setGone(undefined);
    try { await api.unhideJob(id); await load(); if (isWide) setOpen(id); } catch (e) { onError(e); }
  }

  if (!data) return <p className="loading">Finding your matches…</p>;
  if (!data.profile || editing) return <ProfileForm profile={data.profile} onSave={saveProfile} onCancel={editing ? () => setEditing(false) : undefined} />;
  const { profile, jobs } = data, home = countryName(profile.country);
  const collecting = data.collecting && <p className="collecting" role="status">Collecting jobs open to {home}. More will appear over the next few minutes.</p>;
  const mine = profile.fields.length === 0 ? 'All kinds of work' : profile.fields.length === 1 ? FIELDS[profile.fields[0]!] : `My ${profile.fields.length} kinds of work`;
  const work = (
    <select aria-label="Kind of work" value={field} onChange={(e) => setField(e.target.value as typeof field)}>
      <option value="">{mine}</option>
      {profile.fields.length > 0 && <option value="all">All kinds of work</option>}
      {FIELD_IDS.map((f) => <option key={f} value={f}>{FIELDS[f]}</option>)}
    </select>);
  if (view === 'skills') return <>{collecting}<Gaps data={data} work={work} onEdit={() => setEditing(true)} /></>;

  const filtersOn = [posted, where, starter, paid, direct, elsewhere].filter(Boolean).length;
  const shown = open ?? (isWide && !closed ? jobs[0]?.id : undefined);
  function close() {
    setOpen(undefined); setClosed(true);
    document.querySelector<HTMLElement>('.row[aria-current]')?.focus({ preventScroll: true });
  }
  const viewer = shown ? { id: shown, onSave: (stage: 'saved' | 'applied') => void dismiss(shown, stage), onHide: () => void dismiss(shown, 'hidden') } : null;
  return (
    <>
      <div className="filters">
        <input type="search" aria-label="Search jobs" placeholder="Search title, company, place or skill" value={typed} onChange={(e) => setTyped(e.target.value)} />
        {work}
        <button className="quiet" data-guide="filters" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><Icon name="filters" />Filters{filtersOn > 0 && <b className="count">{filtersOn}<span className="sr"> on</span></b>}</button>
        <button className="primary paste" data-guide="paste" onClick={() => setPasting(true)}><Icon name="paste" />Paste a job advert</button>
      </div>
      {showFilters && (
        <div className="more-filters">
          <select aria-label="When it was posted" value={posted} onChange={(e) => setPosted(e.target.value)}><option value="">Posted any time</option><option value="1">Past day</option><option value="7">Past week</option><option value="30">Past month</option><option value="90">Past 3 months</option></select>
          <select aria-label="Remote or on site" value={where} onChange={(e) => setWhere(e.target.value as typeof where)}><option value="">Remote and on site</option><option value="remote">Remote only</option><option value="onsite">On site only</option></select>
          <label className="check" htmlFor="starter"><input id="starter" type="checkbox" checked={starter} onChange={(e) => setStarter(e.target.checked)} />Little or no experience</label>
          <label className="check" htmlFor="paid"><input id="paid" type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />Shows the pay</label>
          <label className="check" htmlFor="direct"><input id="direct" type="checkbox" checked={direct} onChange={(e) => setDirect(e.target.checked)} />Apply on the employer’s own site</label>
          <label className="check" htmlFor="elsewhere"><input id="elsewhere" type="checkbox" checked={elsewhere} onChange={(e) => setElsewhere(e.target.checked)} />Include jobs that don’t accept people in {home}</label>
        </div>)}
      {collecting}
      <div className={isWide && !viewer ? 'split closed' : 'split'}>
        <section className="list" aria-labelledby="list-title">
          <div className="summary">
            <div>
              <h2 id="list-title">{data.strong > 0 ? `${data.strong} strong ${data.strong === 1 ? 'match' : 'matches'}` : 'No strong matches yet'}</h2>
              <p>{data.total} {data.total === 1 ? 'job' : 'jobs'} {elsewhere ? 'worldwide' : `open to ${home}`}</p>
              {data.hidden > 0 && <button className="link" onClick={() => setShowHidden(true)}>{data.hidden} hidden {data.hidden === 1 ? 'job' : 'jobs'}</button>}
            </div>
            <div className="links"><button className="link" onClick={() => setEditing(true)}>Change skills or CV</button><button className="link" data-guide="company" onClick={() => setAdding('')}>Add a company</button></div>
          </div>
          {jobs.length === 0
            ? <div className="empty"><h3>No jobs to show</h3><p>{data.collecting ? 'They’re on their way.' : search || field || filtersOn ? 'Try another search, or turn off a filter.' : 'New jobs are collected every six hours.'}</p>{search && <button className="quiet" onClick={() => setAdding(search)}>Add “{search}” as a company</button>}</div>
            : <ol className={loading ? 'rows updating' : 'rows'} aria-busy={loading}>{jobs.map((job, i) => <Row key={job.id} job={job} first={i === 0} current={job.id === shown} onOpen={() => { setOpen(job.id); setClosed(false); }} onMore={() => { setTyped(job.company); scrollTo({ top: 0 }); }} />)}</ol>}
          <p className="more">{data.total > jobs.length && jobs.length > 0 && `Showing ${jobs.length} of your best. Search to see others. `}Jobs come from <a href="https://himalayas.app" target="_blank" rel="noopener">Himalayas</a>, <a href="https://jobicy.com" target="_blank" rel="noopener">Jobicy</a>, <a href="https://remoteok.com" target="_blank" rel="noopener">Remote OK</a>, <a href="https://www.arbeitnow.com" target="_blank" rel="noopener">Arbeitnow</a> and employers’ own sites.</p>
        </section>
        {isWide && viewer && <div className="pane" data-guide="job" role="region" aria-label="Selected job" key={shown} tabIndex={0}><JobView {...viewer} onClose={close} /></div>}
      </div>
      <div role="status" className="toast">{gone && <p>{DONE[gone.how]}: {gone.title} {gone.how === 'hidden' && <button className="link" onClick={() => void undoHide(gone.id)}>Undo</button>}</p>}</div>
      {adding !== undefined && <AddCompany start={adding} country={profile.country} onClose={() => { setAdding(undefined); void load(); }} onPaste={() => { setAdding(undefined); setPasting(true); }} onShow={(company) => { setAdding(undefined); setField('all'); setTyped(company); setSearch(company); }} />}
      {showHidden && <Hidden onClose={(changed) => { setShowHidden(false); if (changed) void load(); }} />}
      {pasting && <Paste onClose={() => setPasting(false)} onAdded={(job) => { setPasting(false); setOpen(job.id); void load(); }} />}
      {!isWide && viewer && <JobSheet key={shown} {...viewer} onClose={() => setOpen(undefined)} />}
    </>
  );
}

/** One line of the list: enough to decide whether to open it. */
function Row({ job, first, current, onOpen, onMore }: { job: Listed; first: boolean; current: boolean; onOpen: () => void; onMore: () => void }) {
  const pasted = job.source === PASTED, asked = job.have.length + job.missing.length;
  // The most serious one; the rest are in the job itself.
  const [warning] = job.warnings;
  return (
    <li className={job.score >= STRONG ? 'strong' : undefined}>
      <button className="row" aria-current={current || undefined} onClick={onOpen}>
        <span className="score" data-guide={first ? 'score' : undefined}>{job.score}%<span className="sr"> match</span></span>
        <span className="about">
          <b>{job.title}</b>
          <span>{[job.company, job.remote ? 'Remote' : job.location, job.level && LEVEL_LABEL[job.level]].filter(Boolean).join(' · ')}</span>
          {job.salary && <span className="pay">{job.salary}</span>}
          {warning && <span className={`warning ${warning.kind}`}><Icon name="warn" size={15} />{warning.text}</span>}
          <small>{[asked > 0 && `${job.have.length} of ${asked} skills`, pasted ? 'Pasted by you' : shortDate(job.postedAt), !pasted && (isDirect(job) ? 'Employer’s own site' : job.source)].filter(Boolean).join(' · ')}</small>
        </span>
      </button>
      {job.more > 0 && <button className="link more-from" onClick={onMore}>{job.more} more from {job.company}</button>}
    </li>
  );
}
