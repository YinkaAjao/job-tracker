import { useEffect, useRef, useState, type FormEvent } from 'react';
import { KINDS, STAGES, STAGE_LABEL, type Application, type ApplicationInput, type Kind, type Stage } from '../shared/types.ts';
import { today } from './dates.ts';

interface Props { app: Application | null; onSave: (input: ApplicationInput) => Promise<void>; onDelete: (app: Application) => Promise<void>; onClose: () => void; onRead: (jobId: string) => void }

export function Editor({ app, onSave, onDelete, onClose, onRead }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => { dialog.current?.showModal(); }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (name: string) => String(form.get(name) ?? '').trim();
    const stage = get('stage') as Stage;
    const sent = stage === 'applied' || stage === 'interview' || stage === 'offer';
    void run(() => onSave({
      company: get('company'), role: get('role'), kind: get('kind') as Kind, location: get('location'), link: get('link'), notes: get('notes'), stage,
      appliedOn: get('appliedOn') || (sent && !app?.appliedOn ? today() : null),
      followUpOn: get('followUpOn') || null, followUpNote: get('followUpNote'), followedUpOn: app?.followedUpOn ?? null,
    }));
  }

  return (
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }} aria-labelledby="editor-title">
      <form onSubmit={submit}>
        <h2 id="editor-title">{app ? 'Edit application' : 'Add application'}</h2>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="grid">
          <label htmlFor="f-role">Role<input id="f-role" name="role" defaultValue={app?.role} required maxLength={160} /></label>
          <label htmlFor="f-company">Company<input id="f-company" name="company" defaultValue={app?.company} required maxLength={120} /></label>
          <label htmlFor="f-stage">Stage<select id="f-stage" name="stage" defaultValue={app?.stage ?? 'saved'}>{STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></label>
          <label htmlFor="f-kind">Type<select id="f-kind" name="kind" defaultValue={app?.kind ?? 'job'}>{KINDS.map((k) => <option key={k} value={k}>{k[0]!.toUpperCase() + k.slice(1)}</option>)}</select></label>
          <label htmlFor="f-location">Location<input id="f-location" name="location" defaultValue={app?.location} maxLength={120} placeholder="Kigali or Remote" /></label>
          <label htmlFor="f-applied">Date applied<input id="f-applied" name="appliedOn" type="date" defaultValue={app?.appliedOn ?? ''} /></label>
          <label htmlFor="f-link" className="full">Link to the advert<input id="f-link" name="link" type="url" defaultValue={app?.link} placeholder="https://" /></label>
          <label htmlFor="f-next">Next step<input id="f-next" name="followUpNote" defaultValue={app?.followUpNote} maxLength={300} placeholder="Ask for an update" /></label>
          <label htmlFor="f-due">Do it by<input id="f-due" name="followUpOn" type="date" defaultValue={app?.followUpOn ?? ''} /></label>
          <label htmlFor="f-notes" className="full">Notes<textarea id="f-notes" name="notes" rows={4} defaultValue={app?.notes} maxLength={10000} /></label>
        </div>
        {app?.jobId ? <p><button type="button" className="link" onClick={() => onRead(app.jobId!)}>Read the advert and how to apply</button></p> : app?.link && <p><a href={app.link} target="_blank" rel="noreferrer">Open the advert</a></p>}
        <div className="actions">
          {app && <button type="button" className="danger" disabled={busy} onClick={() => (confirming ? void run(() => onDelete(app)) : setConfirming(true))}>{confirming ? 'Delete for good' : 'Delete'}</button>}
          <button type="button" className="quiet" disabled={busy} onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy}>{app ? 'Save changes' : 'Add application'}</button>
        </div>
      </form>
    </dialog>
  );
}
