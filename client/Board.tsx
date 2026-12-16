import { useState } from 'react';
import { isClosed, STAGES, STAGE_LABEL, type Application, type Stage } from '../shared/types.ts';
import { dueLabel, shortDate, today } from './dates.ts';

// Rejected and No reply share a column. Dropping a card there means rejected; opening the card offers both.
const COLUMNS = STAGES.filter((s) => s !== 'no_reply');

interface Props { apps: Application[]; onOpen: (app: Application) => void; onMove: (app: Application, stage: Stage) => void }

export function Board({ apps, onOpen, onMove }: Props) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const now = today();

  return (
    <div className="board" data-guide="columns" tabIndex={0} role="region" aria-label="Applications by stage">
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
              <button key={app.id} draggable className={dragging === app.id ? 'card dragging' : 'card'} onClick={() => onOpen(app)}
                onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', app.company); setDragging(app.id); }}
                onDragEnd={() => { setDragging(null); setOver(null); }}>
                <b>{app.role}</b>
                <span>{app.company}</span>
                <small>{[app.location, isClosed(app.stage) ? STAGE_LABEL[app.stage] : app.appliedOn && `Applied ${shortDate(app.appliedOn)}`].filter(Boolean).join(' · ')}</small>
                {/* Anything due now is in the list above the board. */}
                {app.followUpOn && app.followUpOn > now && !isClosed(stage) && <small className="next">{app.followUpNote || 'Follow up'}: {dueLabel(app.followUpOn, now)}</small>}
              </button>
            ))}
          </section>
        );
      })}
    </div>
  );
}
