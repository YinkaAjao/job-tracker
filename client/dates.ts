/** A day in the user's own time zone, counted from today, as YYYY-MM-DD. */
export function inDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

export const today = () => inDays(0);

export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(date.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }) });
}

export function dueLabel(date: string, now: string): string {
  const days = Math.round((Date.parse(date) - Date.parse(now)) / 86_400_000);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return '1 day late';
  return days < 0 ? `${-days} days late` : shortDate(date);
}
