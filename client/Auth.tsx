import { useState, type FormEvent } from 'react';
import type { User } from '../shared/types.ts';
import { api } from './api.ts';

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
        <h1>Know where every application stands</h1>
        <p>Track each job from saved to offer, and never miss a follow-up.</p>
        <button className="sun" disabled={busy} onClick={() => void run(api.demo)}>Try it with sample data</button>
        <div className="mini" aria-hidden="true">
          {[['Saved', 2], ['Applied', 3], ['Interview', 2], ['Offer', 1]].map(([name, n]) => (
            <div key={name}><b>{name}</b>{Array.from({ length: Number(n) }, (_, i) => <i key={i} />)}</div>))}
        </div>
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
