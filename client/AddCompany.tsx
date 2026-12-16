import { useEffect, useRef, useState, type FormEvent } from 'react';
import { countryName } from '../shared/places.ts';
import { api, ApiError } from './api.ts';

interface Props { start: string; country: string; onShow: (company: string) => void; onPaste: () => void; onClose: () => void }

/** Finds a company's own job page, so nobody has to wait for us to add it. */
export function AddCompany({ start, country, onShow, onPaste, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [asked, setAsked] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState('');
  const [found, setFound] = useState<{ name: string; total: number; open: number; page: string }>();
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setMissing(''); setFound(undefined);
    try { setFound(await api.addCompany(asked.trim())); } catch (err) {
      if (err instanceof ApiError && err.status === 404) setMissing(asked.trim()); else setError((err as Error).message);
    } finally { setBusy(false); }
  }

  const home = countryName(country);
  /** Who to look for by hand, when there's nothing here to read. */
  const elsewhere = missing || (found?.total === 0 ? found.name : '');
  return (
    <dialog ref={dialog} aria-labelledby="company-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <form onSubmit={submit}>
        <div>
          <h2 id="company-title">Add a company</h2>
          <p>We’ll look for its own job page and keep checking it for new jobs.</p>
        </div>
        <label htmlFor="company">Company name, or a link to its jobs<input id="company" autoFocus required minLength={2} maxLength={300} value={asked} onChange={(e) => { setAsked(e.target.value); setFound(undefined); setMissing(''); }} /></label>
        <div role="status" className="company-result">
          {found && found.total > 0 && <p><b>{found.name} is on the list.</b> It has {found.total} open {found.total === 1 ? 'job' : 'jobs'}. {found.open === 0 ? `None are open to ${home} right now, but we’ll keep checking.` : `We found ${found.open} open to ${home}.`} <a href={found.page} target="_blank" rel="noopener">Check it’s the right company</a></p>}
          {found?.total === 0 && <p><b>{found.name} has <a href={found.page} target="_blank" rel="noopener">a job page</a>, but it’s empty.</b> We’ll keep checking it. The company may be advertising somewhere else, so look there too.</p>}
          {missing && <p><b>We can’t read that company’s jobs.</b> It may use a site we don’t support yet. If you find a job there yourself, paste the advert here.</p>}
          {elsewhere && <div className="actions">
            {!elsewhere.includes('/') && <a className="button outline" href={`https://www.google.com/search?${new URLSearchParams({ q: `${elsewhere} careers jobs` })}`} target="_blank" rel="noopener">Search Google</a>}
            <button type="button" className="quiet" onClick={onPaste}>Paste an advert</button>
          </div>}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="quiet" onClick={onClose}>{found ? 'Done' : 'Cancel'}</button>
          {found && found.open > 0 ? <button type="button" className="primary" onClick={() => onShow(found.name)}>See its jobs</button> : <button className="primary" disabled={busy}>{busy ? 'Looking…' : 'Find its jobs'}</button>}
        </div>
      </form>
    </dialog>
  );
}
