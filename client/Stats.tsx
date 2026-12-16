import { perWeek, summarise } from '../shared/stats.ts';
import type { Application } from '../shared/types.ts';
import { shortDate, today } from './dates.ts';

export function Stats({ apps }: { apps: Application[] }) {
  const s = summarise(apps);
  const weeks = perWeek(apps, today());
  const most = Math.max(1, ...weeks.map((w) => w.count));
  const funnel = [['Applied', s.applied], ['Replied', s.replies], ['Interview', s.interviews], ['Offer', s.offers]] as const;

  if (!s.applied) return <div className="empty"><h2>No progress to show yet</h2><p>Once you’ve applied for something, you’ll see how far your applications get.</p></div>;
  return (
    <div className="stats">
      <section>
        <h2>{s.replyRate}% of applications got a reply</h2>
        <p>{s.interviewRate}% led to an interview. {s.waiting === 0 ? 'None are waiting for a reply.' : `${s.waiting} ${s.waiting === 1 ? 'is' : 'are'} still waiting for a reply.`}</p>
        <dl className="funnel" data-guide="funnel">{funnel.map(([label, n]) => (
          <div key={label} className={label.toLowerCase()}><dt>{label}</dt><dd><i style={{ width: `${(n / s.applied) * 100}%` }} /><b>{n}</b></dd></div>))}</dl>
      </section>
      <section>
        <h2>Applications sent each week</h2>
        <ol className="weeks" data-guide="weeks">{weeks.map((w) => (
          <li key={w.week}><b>{w.count}</b><i style={{ height: `${(w.count / most) * 100}%` }} /><span>{shortDate(w.week)}</span></li>))}</ol>
      </section>
    </div>
  );
}
