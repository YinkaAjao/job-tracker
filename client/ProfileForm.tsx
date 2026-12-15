import { useState, type FormEvent } from 'react';
import { LEVELS, type Level, type Profile } from '../shared/match.ts';
import { COUNTRIES } from '../shared/places.ts';
import { SKILL_NAMES } from '../shared/skills.ts';
import { skillsFromCv } from './cv.ts';

const LOOKING_FOR: Record<Level, string> = { entry: 'Internships and entry level', mid: 'Mid level', senior: 'Senior' };

export function ProfileForm({ profile, onSave, onCancel }: { profile: Profile | null; onSave: (profile: Profile) => Promise<void>; onCancel?: () => void }) {
  const [skills, setSkills] = useState<string[]>(profile?.skills ?? []);
  const [country, setCountry] = useState(profile?.country ?? '');
  const [level, setLevel] = useState<Level>(profile?.level ?? 'entry');
  const [found, setFound] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function read(file: File | undefined) {
    if (!file) return;
    setError(''); setFound('Reading your CV…');
    try {
      const inCv = await skillsFromCv(file);
      setSkills(inCv);
      setFound(`Found ${inCv.length} ${inCv.length === 1 ? 'skill' : 'skills'} in your CV. Add any it missed.`);
    } catch (e) { setFound(''); setError((e as Error).message); }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!skills.length) { setError('Add at least one skill.'); return; }
    setBusy(true); setError('');
    try { await onSave({ skills, country, level }); } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <form className="profile" onSubmit={submit}>
      <h2>{profile ? 'Your skills' : 'Find jobs that fit you'}</h2>
      <label className="upload" htmlFor="cv">
        <b>{profile ? 'Read a new CV' : 'Choose your CV'}</b>
        <small>PDF or Word. It’s read on your device and never uploaded: only the skills are saved.</small>
        <input id="cv" type="file" accept=".pdf,.docx,.txt" onChange={(e) => void read(e.target.files?.[0])} />
      </label>
      <p role="status" className="found">{found}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <fieldset>
        <legend>Skills</legend>
        {skills.length > 0 && <ul className="chips">{skills.map((s) => (
          <li key={s}><button type="button" onClick={() => setSkills(skills.filter((x) => x !== s))} aria-label={`Remove ${s}`}>{s}<span aria-hidden="true">×</span></button></li>))}</ul>}
        <label htmlFor="add-skill">Add a skill
          <select id="add-skill" value="" onChange={(e) => setSkills([...skills, e.target.value])}>
            <option value="" disabled>Choose a skill</option>
            {SKILL_NAMES.filter((s) => !skills.includes(s)).sort((a, b) => a.localeCompare(b)).map((s) => <option key={s}>{s}</option>)}
          </select></label>
      </fieldset>
      <div className="grid">
        <label htmlFor="country">Where you live
          <select id="country" required value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="" disabled>Choose a country</option>
            {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select></label>
        <label htmlFor="level">Looking for
          <select id="level" value={level} onChange={(e) => setLevel(e.target.value as Level)}>{LEVELS.map((l) => <option key={l} value={l}>{LOOKING_FOR[l]}</option>)}</select></label>
      </div>
      <div className="actions">
        {onCancel && <button type="button" className="quiet" onClick={onCancel} disabled={busy}>Cancel</button>}
        <button className="primary" disabled={busy}>{profile ? 'Update my matches' : 'Show my matches'}</button>
      </div>
    </form>
  );
}
