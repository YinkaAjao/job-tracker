import { learn } from '../shared/learning.ts';
import type { Matches } from '../shared/match.ts';

export function Gaps({ data, onEdit }: { data: Matches; onEdit: () => void }) {
  const { gaps, reachable, profile } = data;
  if (!gaps.length || !profile) return <div className="empty"><h2>No gaps to show yet</h2><p>This fills in once there are jobs to compare with your skills.</p></div>;
  const most = gaps[0]!.share || 1;
  const best = [...gaps].sort((a, b) => b.unlocks - a.unlocks)[0]!;
  return (
    <section className="gaps">
      <div className="summary">
        <div>
          <h2>{best.unlocks > 0 ? `Learn ${best.skill} for ${best.unlocks} more strong ${best.unlocks === 1 ? 'match' : 'matches'}` : `${gaps[0]!.skill} is the skill you’re missing most often`}</h2>
          <p>Based on {reachable} jobs you can apply for, at your level or one above. Each skill has somewhere to start learning it: many are free, but check the price first.</p>
        </div>
        <button className="quiet" onClick={onEdit}>Change skills or CV</button>
      </div>
      <table>
        <thead><tr><th scope="col">Skill you’re missing</th><th scope="col">Jobs asking for it</th><th scope="col" className="num">New strong matches</th></tr></thead>
        <tbody>{gaps.map((g) => (
          <tr key={g.skill} title={`${g.skill}: ${g.jobs} of ${reachable} jobs`}>
            <th scope="row">{g.skill}<Learn skill={g.skill} /></th>
            <td><span className="bar"><span><i style={{ width: `${(g.share / most) * 100}%` }} /></span>{g.share}%</span></td>
            <td className="num">{g.unlocks > 0 ? `+${g.unlocks}` : '0'}</td>
          </tr>))}</tbody>
      </table>
    </section>
  );
}

/** A place to start, then searches for anything newer. */
function Learn({ skill }: { skill: string }) {
  const { start, search } = learn(skill);
  return (
    <span className="learn">
      {start.map(({ name, url }) => <a key={url} href={url} target="_blank" rel="noopener">{name}</a>)}
      <span>{start.length ? 'More on' : 'Find a course on'} {search.map(({ name, url }, i) => <span key={url}>{i > 0 && ' or '}<a href={url} target="_blank" rel="noopener" aria-label={`${name}: ${skill}`}>{name}</a></span>)}</span>
    </span>
  );
}
