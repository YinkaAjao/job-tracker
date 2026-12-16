import { useState, type FormEvent } from 'react';
import { FIELD_IDS, FIELDS, type Field } from '../shared/fields.ts';
import { LEVELS, type Level, type Profile } from '../shared/match.ts';
import { COUNTRIES } from '../shared/places.ts';
import { SKILL_FIELD, SKILL_NAMES, suggestFields } from '../shared/skills.ts';
import { skillsFromCv } from './cv.ts';
import { SkillLogo } from './SkillLogo.tsx';

const LOOKING_FOR: Record<Level, string> = { entry: 'Internships and entry level', mid: 'Mid level', senior: 'Senior' };
const byName = [...SKILL_NAMES].sort((a, b) => a.localeCompare(b));

export function ProfileForm({ profile, onSave, onCancel }: { profile: Profile | null; onSave: (profile: Profile) => Promise<void>; onCancel?: () => void }) {
  const [skills, setSkills] = useState<string[]>(profile?.skills ?? []);
  const [fields, setFields] = useState<Field[]>(profile?.fields ?? []);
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
      setFields(suggestFields(inCv));
      setFound(`Found ${inCv.length} ${inCv.length === 1 ? 'skill' : 'skills'} in your CV. Check the kinds of work below and add any skills it missed.`);
    } catch (e) { setFound(''); setError((e as Error).message); }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!skills.length) { setError('Add at least one skill.'); return; }
    setBusy(true); setError('');
    try { await onSave({ skills, country, level, fields }); } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <form className="profile" onSubmit={submit}>
      <h2>{profile ? 'Your skills' : 'Find jobs that fit you'}</h2>
      <label className="upload" data-guide="cv" htmlFor="cv">
        <b>{profile ? 'Read a new CV' : 'Choose your CV'}</b>
        <small>PDF or Word. It’s read on your device and never uploaded: only the skills are saved.</small>
        <input id="cv" type="file" accept=".pdf,.docx,.txt" onChange={(e) => void read(e.target.files?.[0])} />
      </label>
      <p role="status" className="found">{found}</p>
      <fieldset>
        <legend>Kinds of work</legend>
        <div className="kinds" data-guide="kinds">{FIELD_IDS.map((f) => (
          <label key={f} htmlFor={`field-${f}`}><input id={`field-${f}`} type="checkbox" checked={fields.includes(f)} onChange={(e) => setFields(e.target.checked ? [...fields, f] : fields.filter((x) => x !== f))} />{FIELDS[f]}</label>))}</div>
        <small>Leave them all empty to see every kind.</small>
      </fieldset>
      <fieldset>
        <legend>Skills</legend>
        {skills.length > 0 && <ul className="chips">{skills.map((s) => (
          <li key={s}><button type="button" onClick={() => setSkills(skills.filter((x) => x !== s))} aria-label={`Remove ${s}`}><SkillLogo skill={s} size={16} />{s}<span aria-hidden="true">×</span></button></li>))}</ul>}
        <label htmlFor="add-skill">Add a skill
          <select id="add-skill" value="" onChange={(e) => setSkills([...skills, e.target.value])}>
            <option value="" disabled>Choose a skill</option>
            {/* Your own kinds of work come first. */}
            {[...FIELD_IDS].sort((a, b) => Number(fields.includes(b)) - Number(fields.includes(a))).map((f) => (
              <optgroup key={f} label={f === 'other' ? 'Languages and other' : FIELDS[f]}>{byName.filter((s) => SKILL_FIELD.get(s) === f && !skills.includes(s)).map((s) => <option key={s}>{s}</option>)}</optgroup>))}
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
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        {onCancel && <button type="button" className="quiet" onClick={onCancel} disabled={busy}>Cancel</button>}
        <button className="primary" disabled={busy}>{profile ? 'Update my matches' : 'Show my matches'}</button>
      </div>
    </form>
  );
}
