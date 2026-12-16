import { useEffect, useRef, useState } from 'react';
import { followUpMessage } from '../shared/followup.ts';
import type { Application } from '../shared/types.ts';
import { api } from './api.ts';

interface Props { app: Application; onSent: () => void; onClose: () => void }

export function FollowUp({ app, onSent, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { subject, body } = followUpMessage(app);
  const [message, setMessage] = useState(body);
  const [copied, setCopied] = useState('');
  const [email, setEmail] = useState('');

  useEffect(() => { dialog.current?.showModal(); }, []);
  // The address may be in the advert. If the advert has gone, they can still copy the message.
  useEffect(() => { if (app.jobId) api.job(app.jobId).then((job) => setEmail(job.emails[0] ?? ''), () => {}); }, [app.jobId]);

  async function copy() {
    try { await navigator.clipboard.writeText(message); setCopied('Copied'); } catch { setCopied('Couldn’t copy. Select the message and copy it yourself.'); }
  }
  const mail = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message.replace(/\r?\n/g, '\r\n'))}`;

  return (
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); onClose(); }} aria-labelledby="follow-title">
      <div className="follow">
        <h2 id="follow-title">Follow up with {app.company}</h2>
        <p>{email ? `The advert gives ${email} for applications.` : 'Reply to the email confirming your application, or message the recruiter.'} Add your name before you send it.</p>
        <label htmlFor="follow-text">Your message<textarea id="follow-text" rows={11} value={message} onChange={(e) => { setMessage(e.target.value); setCopied(''); }} /></label>
        <div className="actions">
          <span role="status" className="copied">{copied}</span>
          <button className="quiet" onClick={onClose}>Cancel</button>
          <button className="quiet" onClick={() => void copy()}>Copy message</button>
          <a className="button outline" href={mail}>Open in email</a>
          <button className="primary" onClick={onSent}>I’ve sent it</button>
        </div>
      </div>
    </dialog>
  );
}
