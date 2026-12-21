import { useState, type FormEvent } from 'react';
import type { User } from '../shared/types.ts';
import { api } from './api.ts';
import { GoogleLogo, Icon } from './icons.tsx';

export function Auth({ initialError, google, onUser }: { initialError: string; google: boolean; onUser: (user: User) => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try { onUser(await api[mode](String(form.get('email')), String(form.get('password')))); } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <div className="auth">
      <section className="pitch">
        <p className="brand">AkaziFit</p>
        <h1>Find the jobs your skills already fit</h1>
        <ul>
          <li><Icon name="jobs" size={24} />See real jobs open to where you live, and how well you fit each one</li>
          <li><Icon name="skills" size={24} />Learn the skills that would open up more of them</li>
          <li><Icon name="board" size={24} />Track every application and know when to follow up</li>
        </ul>
      </section>
      <section className="signin">
        <form onSubmit={submit}>
          <h2>{mode === 'login' ? 'Sign in' : 'Create your account'}</h2>
          {error && <p className="error" role="alert">{error}</p>}
          {google && <><a className="button outline google" href="/api/auth/google"><GoogleLogo />Continue with Google</a><p className="or">or use your email</p></>}
          <label htmlFor="email">Email<input id="email" name="email" type="email" autoComplete="email" required /></label>
          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="password">
              <input id="password" name="password" type={shown ? 'text' : 'password'} required minLength={mode === 'signup' ? 10 : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} aria-describedby={mode === 'signup' ? 'password-rule' : undefined} autoCapitalize="none" spellCheck={false} />
              <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Hide password' : 'Show password'}><Icon name={shown ? 'hide' : 'show'} size={20} /></button>
            </div>
            {mode === 'signup' && <small id="password-rule">At least 10 characters</small>}
          </div>
          <button className="primary" disabled={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</button>
          <p>{mode === 'login' ? 'New here?' : 'Already have an account?'} <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
          <small>Your CV is read on your device and never uploaded. <a href="/privacy.html">Privacy</a></small>
        </form>
      </section>
    </div>
  );
}
