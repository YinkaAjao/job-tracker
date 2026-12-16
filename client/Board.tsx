import { useState } from 'react';
import { isClosed, STAGES, STAGE_LABEL, type Application, type Stage } from '../shared/types.ts';
import { dueLabel, shortDate, today } from './dates.ts';

// Rejected and No reply share a column. Dropping a card there means rejected; the menu on the card has both.
const COLUMNS = STAGES.filter((s) => s !== 'no_reply');

interface Props { apps: Application[]; onOpen: (app: Application) => void; onMove: (app: Application, stage: Stage) => void }

export function Board({ apps, onOpen, onMove }: Props) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const now = today();

  return (
    <div className="board" tabIndex={0} role="region" aria-label="Applications by stage">
      {COLUMNS.map((stage) => {
        const column = apps.filter((a) => a.stage === stage || (stage === 'rejected' && a.stage === 'no_reply'));
        return (
          <section key={stage} className={`column ${stage}${over === stage ? ' over' : ''}`} aria-labelledby={`stage-${stage}`}
            onDragOver={(e) => { if (dragging) { e.preventDefault(); setOver(stage); } }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }}
            onDrop={(e) => {
              e.preventDefault(); setOver(null); setDragging(null);
              const app = apps.find((a) => a.id === dragging);
              if (app && !(isClosed(stage) && isClosed(app.stage))) onMove(app, stage);
            }}>
            <h2 id={`stage-${stage}`}>{stage === 'rejected' ? 'Closed' : STAGE_LABEL[stage]} <span>{column.length}</span></h2>
            {column.map((app) => (
              <article key={app.id} draggable className={dragging === app.id ? 'dragging' : ''}
                onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', app.company); setDragging(app.id); }}
                onDragEnd={() => { setDragging(null); setOver(null); }}>
                <button className="open" onClick={() => onOpen(app)}><b>{app.role}</b><span>{app.company}</span></button>
                <p>{[app.location, app.appliedOn && `Applied ${shortDate(app.appliedOn)}`].filter(Boolean).join(' · ')}</p>
                {app.followUpOn && !isClosed(stage) && <p className={app.followUpOn <= now ? 'next late' : 'next'}>{app.followUpNote || 'Follow up'}: {dueLabel(app.followUpOn, now)}</p>}
                <select aria-label={`Stage for ${app.role} at ${app.company}`} value={app.stage} onChange={(e) => onMove(app, e.target.value as Stage)}>
                  {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
                </select>
              </article>
            ))}
          </section>
        );
      })}
    </div>
  );
}
