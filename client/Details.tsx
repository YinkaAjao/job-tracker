import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LEVEL_LABEL, PASTED, STRONG, type JobDetails } from '../shared/match.ts';
import { api } from './api.ts';
import { shortDate } from './dates.ts';

interface Props {
  id: string; onClose: () => void;
  /** Left out when the job is already on the board. */
  onSave?: (stage: 'saved' | 'applied') => void;
}

/** Everything we know about one job, in a panel over the page. */
export function Details({ id, onClose, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [job, setJob] = useState<JobDetails>();
  const [error, setError] = useState('');
  const [opened, setOpened] = useState(false);
  const pasted = job?.source === PASTED, contact = job?.url || job?.emails.length;

  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  useEffect(() => {
    let current = true;
    api.job(id).then((j) => { if (current) setJob(j); }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [id]);

  return (
    <dialog ref={dialog} className="panel" aria-label={job ? `${job.title} at ${job.company}` : 'Job details'} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet">
        <div className="close"><button className="quiet" onClick={onClose}>Close</button></div>
        {error ? <p className="error" role="alert">{error}</p> : !job ? <p className="loading">Opening the job…</p> : (
          <>
            <header>
              <h2>{job.title}</h2>
              <p>{job.company}</p>
            </header>
            <dl className="facts">
              <Fact name="Pay">{job.salary || 'Not stated'}</Fact>
              <Fact name="Type">{job.type || 'Not stated'}</Fact>
              <Fact name="Level">{job.level ? LEVEL_LABEL[job.level] : 'Not stated'}</Fact>
              <Fact name="Where">{pasted && !job.location ? 'Not stated' : `${job.remote ? 'Remote' : 'On site'}${job.location ? `: ${job.location}` : ''}`}</Fact>
              {!pasted && <Fact name="Open to you">{{ open: 'Yes, they accept people where you live', unstated: 'Not stated, so check first', closed: 'Not from where you live' }[job.access]}</Fact>}
              {pasted ? <Fact name="Closes">{job.closesAt ? shortDate(job.closesAt) : 'Not stated'}</Fact> : <Fact name="Posted">{shortDate(job.postedAt)}{job.closesAt && `, listed until ${shortDate(job.closesAt)}`}</Fact>}
            </dl>

            {job.warnings.length > 0 && (
              <section className="think" aria-labelledby="think-title">
                <h3 id="think-title">Before you apply</h3>
                <ul className="warnings">{job.warnings.map((w) => <li key={w.kind} className={w.kind}>{w.text}</li>)}</ul>
                {job.moneyRequest && <><blockquote>{job.moneyRequest}</blockquote><p>Don’t send money. Contact the employer through their own website to check the job is real.</p></>}
              </section>)}

            <section className="apply" aria-labelledby="apply-title">
              <h3 id="apply-title">How to apply</h3>
              {job.howToApply.length > 0 && <><p>The advert says:</p><ul className="quotes">{job.howToApply.map((line) => <li key={line}>{line}</li>)}</ul></>}
              <p>{!pasted && `Applications go through the original advert on ${job.source}. `}{pasted && !contact && 'We found no link or email in this advert, so check where you copied it from. '}A real employer never asks you to pay to apply.</p>
              <div className="actions">
                {job.url && <a className="button primary" href={job.url} target="_blank" rel="noopener" onClick={() => setOpened(true)}>{pasted ? 'Open the advert’s link' : `Apply on ${job.source}`}</a>}
                {job.emails.map((email) => <a key={email} className="button primary" href={`mailto:${email}?subject=${encodeURIComponent(`Application: ${job.title}`)}`} onClick={() => setOpened(true)}>Email {email}</a>)}
                {onSave && !opened && !contact && <button className="primary" onClick={() => onSave('applied')}>I’ve applied</button>}
                {onSave && !opened && <button className="quiet" onClick={() => onSave('saved')}>Save for later</button>}
              </div>
              {onSave && opened && (
                <div className="sent" role="status"><p>Did you send your application?</p>
                  <div className="actions"><button className="primary" onClick={() => onSave('applied')}>Yes, add it as Applied</button><button className="quiet" onClick={() => onSave('saved')}>Not yet, save it</button></div></div>)}
            </section>

            <section>
              <h3>Your fit: {job.score}%{job.score >= STRONG && ', a strong match'}</h3>
              {job.have.length + job.missing.length === 0 && <p>This advert names no skills we recognise, so it can’t be scored. Read it below to judge for yourself.</p>}
              {job.have.length > 0 && <><p>You have</p><ul className="skills">{job.have.map((s) => <li key={s} className="have">{s}</li>)}</ul></>}
              {job.missing.length > 0 && <><p>Also asked for</p><ul className="skills">{job.missing.map((s) => <li key={s}>{s}</li>)}</ul></>}
            </section>

            <section>
              <h3>The full advert</h3>
              {job.description ? <Advert text={job.description} /> : <p>We don’t have the text of this one yet. <a href={job.url} target="_blank" rel="noopener">Read it on {job.source}</a>.</p>}
            </section>
          </>
        )}
      </div>
    </dialog>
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
