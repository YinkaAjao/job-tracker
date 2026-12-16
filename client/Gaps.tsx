import type { ReactNode } from 'react';
import { effort, showIt } from '../shared/effort.ts';
import type { Gap, Matches } from '../shared/match.ts';
import { Icon } from './icons.tsx';
import { Learn } from './Learn.tsx';
import { SkillLogo } from './SkillLogo.tsx';

const matches = (n: number) => `${n} more strong ${n === 1 ? 'match' : 'matches'}`;
/** The most new strong matches for the time it takes, so a three-year qualification doesn't come first for a couple of jobs. */
const payoff = (g: Gap) => (g.unlocks + g.jobs / 1000) / Math.sqrt(effort(g.skill).weeks);

export function Gaps({ data, work, onEdit }: { data: Matches; work: ReactNode; onEdit: () => void }) {
  const { gaps, reachable, profile } = data;
  const best = profile && [...gaps].sort((a, b) => payoff(b) - payoff(a))[0];
  const others = gaps.filter((g) => g !== best), most = others[0]?.jobs || 1;
  return (
    <section className="gaps">
      <div className="toolbar">{work}<button className="quiet" data-guide="edit-skills" onClick={onEdit}>Change skills or CV</button></div>
      {!best ? <div className="empty"><h2>No gaps to show yet</h2><p>This fills in once there are jobs to compare with your skills.</p></div> : (
        <>
          <section className="next-skill" data-guide="next-skill" aria-labelledby="next-title">
            <h2 id="next-title"><span className="tile"><SkillLogo skill={best.skill} size={32} /></span>Best skill to learn next: {best.skill}</h2>
            <p>{best.jobs} {best.jobs === 1 ? 'job asks' : 'jobs ask'} for it. Time to learn: {effort(best.skill).label.toLowerCase()}.{best.unlocks > 0 && <> It could give you <b>{matches(best.unlocks)}</b>.</>}</p>
            <p className="show-it"><Icon name="check" /><span><b>Then put it on your CV.</b> {showIt(best.skill)}</span></p>
            <Learn skill={best.skill} />
          </section>
          <h2>Other skills employers want</h2>
          <p className="basis">From {reachable} jobs at your level or one above. Times are our rough estimates for learning the basics at about 5 hours a week. Many courses are free, but check the price first.</p>
          <ol>{others.map((g, i) => (
            <li key={g.skill} data-guide={i === 0 ? 'other-skills' : undefined}>
              <span className="tile"><SkillLogo skill={g.skill} size={28} /></span>
              <div>
                <h3>{g.skill}</h3>
                <p>{effort(g.skill).label}{g.unlocks > 0 && <> · <b>{matches(g.unlocks)}</b></>}</p>
                <p>On your CV: {showIt(g.skill)}</p>
                <Learn skill={g.skill} />
              </div>
              <div className="asked"><span>{g.jobs} {g.jobs === 1 ? 'job asks' : 'jobs ask'} for it</span><i style={{ width: `${(g.jobs / most) * 100}%` }} /></div>
            </li>))}</ol>
        </>)}
    </section>
  );
}
