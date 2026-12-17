import { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface Step { at: string; title: string; text: string }

/** Each page has its own steps, shown the first time someone opens it. Each points at something marked with data-guide, and is skipped if that isn't showing. */
const STEPS = {
  profile: [
    { at: 'cv', title: 'Start with your CV', text: 'We pick out your skills on your own device. The file itself is never uploaded.' },
    { at: 'kinds', title: 'Choose the work you want', text: 'You’ll only see these kinds of jobs. Leave them all empty to see everything.' },
  ],
  jobs: [
    { at: 'score', title: 'See how well you fit', text: 'This is how much of the advert you match. Yellow means a strong match. Press a job to open it.' },
    { at: 'apply', title: 'Follow the steps to apply', text: 'You apply on the employer’s site or a job board, not here. These steps tell you what to expect when you get there.' },
    { at: 'filters', title: 'Narrow the list', text: 'Show only new jobs, ones for beginners, or ones on the employer’s own site. To bring back a job you hid, use the link under the job count.' },
    { at: 'company', title: 'Add companies you like', text: 'Type a name and we’ll look for its own job page. If we find it, its jobs join the list.' },
    { at: 'paste', title: 'Found a job somewhere else?', text: 'Paste any advert, even from WhatsApp, to see how well you fit and check for warning signs.' },
  ],
  board: [
    { at: 'todo', title: 'Start here each day', text: 'These are the applications that need something from you, such as a follow-up message.' },
    { at: 'columns', title: 'Move jobs along', text: 'Drag a job to the next column when you hear back, or open it to change its stage and add notes.' },
    { at: 'add', title: 'Add jobs from anywhere', text: 'Jobs you save or apply for appear on their own. Use this for ones you applied to somewhere else.' },
  ],
  skills: [
    { at: 'next-skill', title: 'One skill to focus on', text: 'It would add the most strong matches for the time it takes to learn, based on jobs open to you.' },
    { at: 'other-skills', title: 'What employers ask for', text: 'Each skill shows how long it takes to learn, how to show it on your CV, and where to start.' },
    { at: 'edit-skills', title: 'Learned something new?', text: 'Add it here, and your matches update straight away.' },
  ],
  stats: [
    { at: 'funnel', title: 'See where applications stop', text: 'Few replies? Work on your CV. Replies but no offers? Practise for interviews.' },
    { at: 'weeks', title: 'Keep a steady pace', text: 'This counts the applications you sent each week.' },
  ],
} satisfies Record<string, Step[]>;
export type Page = keyof typeof STEPS;
/** For a page that has nothing on it yet. */
const EMPTY: Step = { at: 'page', title: 'Nothing here yet', text: 'This page fills in once you save or apply for a job. Come back to the guide then.' };

const visible = (at: string) => [...document.querySelectorAll<HTMLElement>(`[data-guide="${at}"]`)].find((e) => e.getClientRects().length > 0);
// The steps to apply load a moment after the rest, so until then we point at the space they'll fill.
const find = (at: string) => visible(at) ?? (at === 'apply' ? visible('job') : undefined);
const key = (page: Page, who: string) => `guide:v2:${page}:${who}`;
/** Also kept here, because storage can be blocked. */
const seen = new Set<string>();

export const guideSeen = (page: Page, who: string) => { const k = key(page, who); try { return seen.has(k) || localStorage.getItem(k) !== null; } catch { return seen.has(k); } };
const remember = (page: Page, who: string) => { const k = key(page, who); seen.add(k); try { localStorage.setItem(k, 'seen'); } catch { /* Offered again next time. */ } };

/** Room to leave for the card when deciding whether it fits above or below. */
const CARD_HEIGHT = 230;

export function Guide({ page, who, onClose }: { page: Page; who: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [at, setAt] = useState(0);
  const [box, setBox] = useState<DOMRect>();
  const step = steps[at];

  // The page has to be drawn before we can see what's on it.
  useLayoutEffect(() => { const showing = STEPS[page].filter((s) => find(s.at)); setSteps(showing.length ? showing : [EMPTY]); }, [page]);
  useEffect(() => { if (step && !dialog.current?.open) dialog.current?.showModal(); }, [step]);
  useLayoutEffect(() => {
    const target = step && find(step.at);
    if (!target) return;
    target.scrollIntoView({ block: 'center' });
    const measure = () => setBox(target.getBoundingClientRect());
    measure();
    addEventListener('resize', measure); addEventListener('scroll', measure, true);
    return () => { removeEventListener('resize', measure); removeEventListener('scroll', measure, true); };
  }, [step]);

  function finish() { if (step !== EMPTY) remember(page, who); scrollTo({ top: 0 }); onClose(); }
  if (!step) return null;
  const last = at === steps.length - 1, width = Math.min(360, innerWidth - 32);
  const place = box && {
    width, left: Math.max(16, Math.min(box.left, innerWidth - width - 16)),
    ...(box.bottom + CARD_HEIGHT < innerHeight ? { top: box.bottom + 18 } : box.top > CARD_HEIGHT ? { bottom: innerHeight - box.top + 18 } : { bottom: 16 }),
  };
  return (
    <dialog ref={dialog} className="guide" aria-labelledby="guide-title" onCancel={(e) => { e.preventDefault(); finish(); }}>
      {box && <div className="spot" style={{ top: box.top - 6, left: box.left - 6, width: box.width + 12, height: box.height + 12 }} />}
      <div className="guide-card" style={place} aria-live="polite">
        <h2 id="guide-title">{step.title}</h2>
        <p>{step.text}</p>
        <div className="actions">
          <span>{at + 1} of {steps.length}</span>
          {!last && <button onClick={finish}>Skip</button>}
          <button className="primary" autoFocus onClick={() => (last ? finish() : setAt(at + 1))}>{last ? 'Got it' : 'Next'}</button>
        </div>
      </div>
    </dialog>
  );
}
