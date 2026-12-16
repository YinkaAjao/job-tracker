import { useEffect, useRef, useState, type ReactNode } from 'react';
import { applySteps, findElsewhere, isDirect } from '../shared/apply.ts';
import { SKILL_NAMES } from '../shared/skills.ts';
import { LEVEL_LABEL, PASTED, STRONG, type JobDetails } from '../shared/match.ts';
import { api } from './api.ts';
import { shortDate } from './dates.ts';
import { Icon } from './icons.tsx';
import { SkillHelp } from './Learn.tsx';
import { SkillLogo } from './SkillLogo.tsx';

interface Props {
  id: string;
  /** Left out when the job is already on the board. */
  onSave?: (stage: 'saved' | 'applied') => void;
  onHide?: () => void;
  /** Only where the job sits beside the list. */
  onClose?: () => void;
}

/** The same job, filling the screen: used on phones and from the board. */
export function JobSheet({ onClose, ...props }: Omit<Props, 'onClose'> & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className="panel" aria-label="Job details" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="close"><button onClick={onClose}><Icon name="back" />Back</button></div>
      <JobView {...props} />
    </dialog>
  );
}

/** Everything about one job. How to apply comes first, because that's what people are here to do. */
export function JobView({ id, onSave, onHide, onClose }: Props) {
  const [job, setJob] = useState<JobDetails>();
  const [error, setError] = useState('');
  const [opened, setOpened] = useState(false);

  useEffect(() => { api.job(id).then(setJob, (e: Error) => setError(e.message)); }, [id]);

  if (error) return <div className="view"><p className="error" role="alert">{error}</p></div>;
  if (!job) return <p className="loading">Opening the job…</p>;

  const pasted = job.source === PASTED, direct = isDirect(job), steps = applySteps(job), contact = Boolean(job.url || job.emails.length);
  const asked = job.have.length + job.missing.length;
  const left = () => setOpened(true);
  return (
    <article className="view">
      <header>
        <div>
          <h2>{job.title}</h2>
          <p>{job.company}</p>
        </div>
        {onSave && <div className="actions"><button className="quiet" onClick={() => onSave('saved')}><Icon name="save" />Save</button>{onHide && <button className="quiet" onClick={onHide}><Icon name="hide" />Hide</button>}{onClose && <button className="icon-button" onClick={onClose} aria-label="Close job" title="Close"><Icon name="close" size={22} /></button>}</div>}
      </header>

      <dl className="facts">
        <Fact name="Pay">{job.salary || 'Not stated'}</Fact>
        {job.type && <Fact name="Type">{job.type}</Fact>}
        {job.level && <Fact name="Level">{LEVEL_LABEL[job.level]}</Fact>}
        {(job.location || !pasted) && <Fact name="Where">{job.remote ? `Remote${job.location && job.location !== 'Anywhere' ? ` (${job.location})` : ''}` : job.location || 'On site'}</Fact>}
        {job.closesAt && pasted && <Fact name="Closes">{shortDate(job.closesAt)}</Fact>}
        {!pasted && <Fact name="Posted">{shortDate(job.postedAt)}</Fact>}
      </dl>

      {job.warnings.length > 0 && <ul className="warnings">{job.warnings.map((w) => <li key={w.kind} className={w.kind}><Icon name="warn" size={16} />{w.text}</li>)}</ul>}
      {job.moneyRequest && <div className="money-request"><p>The advert says: “{job.moneyRequest}”</p><p><b>Don’t send money.</b> Contact the employer through their own website to check the job is real.</p></div>}

      <section className="apply" aria-labelledby="apply-title" data-guide="apply">
        <h3 id="apply-title">How to apply</h3>
        {job.access === 'unstated' && <p>They don’t say which countries they accept, so check that first.</p>}
        {job.access === 'closed' && <p><b>They don’t accept people where you live.</b></p>}
        {steps.length > 0 && <ol className="steps">{steps.map((step) => <li key={step}>{step}</li>)}</ol>}
        {job.howToApply.length > 0 && <div className="quotes"><p>{steps.length > 0 ? 'The advert also says:' : 'The advert says:'}</p><ul>{job.howToApply.map((line) => <li key={line}>{line}</li>)}</ul></div>}
        {pasted && !contact && <p>There’s no link or email in this advert, so check where you copied it from.</p>}
        <div className="actions">
          {job.url && <a className="button primary" href={job.url} target="_blank" rel="noopener" onClick={left}>{pasted ? 'Open the link' : direct ? `Apply at ${job.company}` : `Apply on ${job.source}`}<Icon name="open" /></a>}
          {job.emails.map((email) => <a key={email} className={job.url ? 'button outline' : 'button primary'} href={`mailto:${email}?subject=${encodeURIComponent(`Application: ${job.title}`)}`} onClick={left}><Icon name="mail" />Email {email}</a>)}
        </div>
        {!pasted && !direct && <p>Stuck? <a href={findElsewhere(job)} target="_blank" rel="noopener" onClick={left}>Look for this job on {job.company}’s own site</a>.</p>}
        {onSave && (opened || (pasted && !contact)) && <div className="sent" role="status"><p>Did you apply?</p><div className="actions"><button className="primary" onClick={() => onSave('applied')}>Yes, track it</button><button className="quiet" onClick={() => onSave('saved')}>Not yet, save it</button></div></div>}
      </section>

      <section>
        <h3>{asked === 0 ? 'Your fit' : `You have ${job.have.length} of the ${asked} skills`}{job.score >= STRONG && <span className="tag">Strong match</span>}</h3>
        {asked === 0 ? <p>This advert names no skills we recognise, so read it below to judge for yourself.</p>
          : <Skills have={job.have} missing={job.missing} />}
      </section>

      <section>
        <h3>The full advert</h3>
        {job.description ? <Advert text={job.description} /> : <p>We don’t have the text of this one yet. <a href={job.url} target="_blank" rel="noopener">Read it on {job.source}</a>.</p>}
      </section>
    </article>
  );
}

const known = new Set(SKILL_NAMES);
/** "Java, Go or Python" is one requirement, met by any of the three. */
const each = (missing: string) => missing.split(/, | or /).filter((s) => known.has(s));

/** Press a skill to see where to learn it. */
function Skills({ have, missing }: { have: string[]; missing: string[] }) {
  const [open, setOpen] = useState<string>();
  const chip = (s: string, has: boolean) => <li key={s}><button className={has ? 'have' : undefined} aria-expanded={open === s} onClick={() => setOpen(open === s ? undefined : s)}><SkillLogo skill={each(s)[0] ?? s} size={16} /><span className="sr">{has ? 'You have: ' : 'Missing: '}</span>{s}{has && <Icon name="check" size={15} />}</button></li>;
  return (
    <>
      <p className="hint">Press a skill to see where to learn it.</p>
      <ul className="skills">{have.map((s) => chip(s, true))}{missing.map((s) => chip(s, false))}</ul>
      {open && <SkillHelp key={open} skills={each(open)} have={have.includes(open)} />}
    </>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>;

/** Lays the advert out again from the headings and list items kept by the server. */
function Advert({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let items: string[] = [];
  const endList = () => { if (items.length) blocks.push(<ul key={blocks.length}>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>); items = []; };
  for (const line of text.split('\n')) {
    if (line.startsWith('• ')) { items.push(line.slice(2)); continue; }
    endList();
    blocks.push(line.startsWith('# ') ? <h4 key={blocks.length}>{line.slice(2)}</h4> : <p key={blocks.length}>{line}</p>);
  }
  endList();
  return <div className="advert">{blocks}</div>;
}
