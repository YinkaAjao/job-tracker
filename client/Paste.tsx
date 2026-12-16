import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { JobDetails } from '../shared/match.ts';
import { readPasted, type Pasted } from '../shared/pasted.ts';
import { api } from './api.ts';

const BLANK: Pasted = { title: '', company: '', location: '', link: '', closesOn: '' };

/** Scores an advert found anywhere else: a noticeboard, LinkedIn or a WhatsApp group. */
export function Paste({ onAdded, onClose }: { onAdded: (job: JobDetails) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState('');
  const [about, setAbout] = useState<Pasted>(BLANK);
  // Fields you've typed in yourself are never overwritten.
  const [mine, setMine] = useState<Partial<Record<keyof Pasted, true>>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);

  function read(next: string) {
    setText(next);
    const found = readPasted(next);
    setAbout((now) => Object.fromEntries((Object.keys(BLANK) as (keyof Pasted)[]).map((k) => [k, mine[k] ? now[k] : found[k]])) as unknown as Pasted);
  }
  const field = (key: keyof Pasted) => ({ id: `p-${key}`, value: about[key], onChange: (e: { target: { value: string } }) => { setMine({ ...mine, [key]: true }); setAbout({ ...about, [key]: e.target.value }); } });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try { onAdded(await api.addJob({ ...about, text })); } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <dialog ref={dialog} aria-labelledby="paste-title" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}>
      <form onSubmit={submit}>
        <div>
          <h2 id="paste-title">Paste a job advert</h2>
          <p>Found a job somewhere else, such as Job in Rwanda, LinkedIn or a WhatsApp group? Paste it here to see how well you fit. Only you can see it.</p>
        </div>
        <label htmlFor="p-text">The advert<textarea id="p-text" rows={9} required minLength={40} maxLength={15000} value={text} onChange={(e) => read(e.target.value)} placeholder="Copy the whole advert, including how to apply" /></label>
        <div className="grid">
          <label htmlFor="p-title">Job title<input {...field('title')} required maxLength={160} /></label>
          <label htmlFor="p-company">Company<input {...field('company')} required maxLength={120} /></label>
          <label htmlFor="p-location">Location<input {...field('location')} maxLength={120} placeholder="Kigali, Rwanda" /></label>
          <label htmlFor="p-closesOn">Closing date<input {...field('closesOn')} type="date" /></label>
          <label htmlFor="p-link" className="full">Link, if there is one<input {...field('link')} type="url" maxLength={2000} placeholder="https://" /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="quiet" disabled={busy} onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy}>See how I fit</button>
        </div>
      </form>
    </dialog>
  );
}
