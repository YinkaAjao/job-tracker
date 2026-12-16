import { useEffect, useRef, useState } from 'react';
import type { HiddenJob } from '../shared/match.ts';
import { api } from './api.ts';

/** Jobs you've hidden, so hiding one by mistake is never final. */
export function Hidden({ onClose }: { onClose: (changed: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [jobs, setJobs] = useState<HiddenJob[]>();
  const [changed, setChanged] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    api.hidden().then(setJobs, (e: Error) => setError(e.message));
  }, []);
  async function show(job: HiddenJob) {
    setError('');
    try { await api.unhideJob(job.id); setJobs((all) => all?.filter((j) => j.id !== job.id)); setChanged(true); } catch (e) { setError((e as Error).message); }
  }

  return (
    <dialog ref={dialog} aria-labelledby="hidden-title" onCancel={(e) => { e.preventDefault(); onClose(changed); }}>
      <div className="hidden-jobs">
        <h2 id="hidden-title">Hidden jobs</h2>
        <p>They stay out of your list until you show them again, or the advert closes.</p>
        {error && <p className="error" role="alert">{error}</p>}
        {!jobs ? !error && <p>Loading…</p> : jobs.length === 0 ? <p><b>Nothing is hidden.</b></p>
          : <ul>{jobs.map((job) => <li key={job.id}><p><b>{job.title}</b><span>{job.company}</span></p><button className="quiet" onClick={() => void show(job)} aria-label={`Show ${job.title} at ${job.company} again`}>Show again</button></li>)}</ul>}
        <div className="actions"><button className="primary" onClick={() => onClose(changed)}>Done</button></div>
      </div>
    </dialog>
  );
}
