import { useState, type FormEvent } from 'react';
import type { Sample, User } from '../shared/types.ts';
import { api } from './api.ts';

const TRY: [Sample, string][] = [['software', 'Software student'], ['finance', 'Junior accountant'], ['marketing', 'Marketing graduate']];

export function Auth({ initialError, onUser }: { initialError: string; onUser: (user: User) => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<User>) {
    setBusy(true); setError('');
    try { onUser(await action()); } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run(() => api[mode](String(form.get('email')), String(form.get('password'))));
  }

  return (
    <div className="auth">
      <section className="pitch">
        <h1>Find the jobs your skills already fit</h1>
        <p>Upload your CV and get real, current jobs ranked by how well you fit, with the full advert and how to apply.</p>
        <div className="try" role="group" aria-labelledby="try-label">
          <b id="try-label">Try it with a sample CV</b>
          <div>{TRY.map(([sample, name]) => <button key={sample} className="sun" disabled={busy} onClick={() => void run(() => api.demo(sample))}>{name}</button>)}</div>
        </div>
        <ul className="points">
          <li>All kinds of work, from finance and marketing to design and software</li>
          <li>Jobs that don’t accept people where you live are left out</li>
          <li>Your CV is read on your device and never uploaded</li>
          <li>Save a job and track it from applied to offer</li>
        </ul>
      </section>
      <section className="signin">
        <form onSubmit={submit}>
          <h2>{mode === 'login' ? 'Sign in' : 'Create your account'}</h2>
          {error && <p className="error" role="alert">{error}</p>}
          <label htmlFor="email">Email<input id="email" name="email" type="email" autoComplete="email" required /></label>
          <label htmlFor="password">Password<input id="password" name="password" type="password" required minLength={mode === 'signup' ? 10 : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            {mode === 'signup' && <small>At least 10 characters</small>}</label>
          <button className="primary" disabled={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</button>
          <p>{mode === 'login' ? 'New here?' : 'Already have an account?'} <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
        </form>
      </section>
    </div>
  );
}
