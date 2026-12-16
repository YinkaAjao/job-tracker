/** Turns the HTML that job boards send into text that's safe to store and show. */
import { unmark } from '../shared/pasted.ts';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•', hellip: '…' };
const decode = (s: string) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) => {
  if (name) return ENTITIES[name.toLowerCase()] ?? all;
  const code = hex ? parseInt(hex, 16) : Number(dec);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
});

/** Feeds break their HTML in different ways. This gives us ordinary tags, without scripts or styles. */
function repair(html: string): string {
  // Some send UTF-8 that was misread as Latin-1, which turns ’ into three odd characters.
  const fixed = html.replace(/[Â-ô][\u0080-¿]+/g, (bytes) => {
    const text = Buffer.from(bytes, 'latin1').toString('utf8');
    return text.includes('�') ? bytes : text;
  });
  // Others escape the tags, so decode those before they're removed.
  return (/&lt;\/?\w/.test(fixed) ? decode(fixed) : fixed).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ');
}

const BLOCK = /<\/?(?:p|div|li|br|h\d|ul|ol|tr|section|article)\b[^>]*>/gi;
// Postgres text can't hold null characters, and one would reject the whole batch.
const tidy = (tagged: string) => decode(tagged.replace(BLOCK, '\n').replace(/<[^>]*>/g, '')).replace(/\0/g, '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n[\s\n]*/g, '\n').trim();

export const plainText = (html: string) => tidy(repair(html));

const LONGEST = 12_000;

/** Keeps the advert's headings ("# ") and list items ("• ") so it can be laid out again. */
export function readable(html: string): string {
  const marked = repair(html)
    .replace(/<h\d\b[^>]*>/gi, '\n# ').replace(/<li\b[^>]*>(?:\s|<p\b[^>]*>)*/gi, '\n• ')
    // Many adverts use a line of bold text as a heading.
    .replace(/(?<=<(?:p|div)\b[^>]*>\s*|<br\s*\/?>\s*)<(strong|b)\b[^>]*>((?:(?!<\/\1>)[\s\S]){2,90})<\/\1>:?\s*(?=<\/(?:p|div)>|<br)/gi, '\n# $2\n');
  const lines = tidy(marked).split('\n').map((line) => line.replace(/^[•*·▪●-]\s*(?=\S)/, '• ').replace(/^(?:# |• )+(?=# |• )/, '').replace(/^(# .*?):?$/, '$1').trim()).filter((line) => /[\p{L}\p{N}]/u.test(line));
  const text = lines.join('\n');
  if (text.length <= LONGEST) return text;
  return `${text.slice(0, text.lastIndexOf('\n', LONGEST))}\n(The rest is on the original advert.)`;
}

/** The same layout for an advert pasted as plain text. */
export function readableText(text: string): string {
  return unmark(text).replace(/\0/g, '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => /[\p{L}\p{N}]/u.test(l)).map((line) => {
    const item = /^(?:[•*·▪●➢✓✔–-]|\d{1,2}[.)])\s+(.+)$/.exec(line)?.[1];
    if (item) return `• ${item}`;
    const heading = line.length < 70 && !/[.@]/.test(line) && (line.endsWith(':') || (line === line.toUpperCase() && /\p{Lu}{3}/u.test(line)));
    return heading ? `# ${line.replace(/:$/, '')}` : line;
  }).join('\n').slice(0, LONGEST);
}

/** Email addresses in the sentences about applying; with `anywhere`, in the whole advert. */
export function applyEmails(description: string, anywhere: boolean): string[] {
  const find = (text: string) => [...new Set(text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? [])].slice(0, 3);
  const given = find(howToApply(description).join('\n'));
  return given.length || !anywhere ? given : find(description);
}

const shorten = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, text.lastIndexOf(' ', max)).replace(/[,;:.\s]+$/, '')}…`);

const ROLE_HEADING = /\b(?:role|position|job (?:summary|description|purpose|overview)|overview|summary|opportunity|responsibilit\w+|what you|you(?:['’]ll| will)|duties|the job)\b/i;
const COMPANY_HEADING = /\b(?:about (?:us|the company|our)|who we are|our (?:story|mission|values)|company)\b/i;
const COMPANY_LINE = /\b(?:headquartered in|our investors|(?:was )?founded (?:in|by)|connects elite)\b/i;
const ROLE_LINE = /^(?:as (?:a|an|our|the) |in this role|this (?:role|position|is an? )|the role|you(?:['’]ll| will| are)|we(?:['’]re| are) (?:looking for|hiring|seeking|recruiting)|we need|we want|the (?:successful|ideal) candidate|(?:[\w.&-]+ ){1,4}is (?:looking for|hiring|seeking))/i;

/** One or two lines for the job card: what the role is, rather than who the company is, where we can tell. */
export function summarise(excerpt: string, description: string): string {
  let heading = '', underRole = '', aboutRole = '', any = '';
  for (const raw of description.split('\n')) {
    if (raw.startsWith('# ')) { heading = raw; continue; }
    const line = raw.replace(/^• /, '');
    if (line.length < 50 || COMPANY_LINE.test(line)) continue;
    const sentence = line.split(/(?<=[.!?])\s+/).findIndex((s) => ROLE_LINE.test(s));
    if (!aboutRole && sentence >= 0) aboutRole = line.split(/(?<=[.!?])\s+/).slice(sentence).join(' ');
    if (!underRole && ROLE_HEADING.test(heading) && !COMPANY_HEADING.test(heading)) underRole = line;
    any ||= line;
  }
  return shorten((aboutRole || underRole || excerpt || any).replace(/\s+/g, ' ').trim(), 220);
}

const PERIOD: Record<string, string> = { annual: 'a year', yearly: 'a year', year: 'a year', monthly: 'a month', month: 'a month', weekly: 'a week', week: 'a week', daily: 'a day', day: 'a day', hourly: 'an hour', hour: 'an hour' };

export function salaryText(min: unknown, max: unknown, currency: unknown, period: unknown): string {
  const [low, high] = [Number(min) || 0, Number(max) || 0], per = PERIOD[String(period ?? '').toLowerCase()];
  if (!per || low < 0 || high < 0 || !(low || high)) return '';
  let money: Intl.NumberFormat;
  try { money = new Intl.NumberFormat('en', { style: 'currency', currency: String(currency), maximumFractionDigits: 0 }); } catch { return ''; }
  if (low && high && low !== high) return `${money.format(Math.min(low, high))}–${money.format(Math.max(low, high))} ${per}`;
  return `${low ? (high ? '' : 'From ') : 'Up to '}${money.format(low || high)} ${per}`;
}

const APPLYING = /\b(?:to apply|how to apply|apply (?:by|via|at|through|directly|with|before)|(?:send|submit|email|e-mail|attach|include|upload|share)\b[^.\n]{0,60}\b(?:cv|resume|résumé|cover letter|portfolio|application|work samples?)|applications? (?:close|deadline|process|must|should|will be)|mention the word|cover letter)\b/i;

/** What the advert says about applying, in its own words. */
export function howToApply(description: string): string[] {
  const sentences = description.split('\n').filter((line) => !line.startsWith('# ')).flatMap((line) => line.replace(/^• /, '').split(/(?<=[.!?])\s+(?=[\p{Lu}"“])/u));
  return [...new Set(sentences.map((s) => s.trim()).filter((s) => s.length > 25 && APPLYING.test(s)))].slice(0, 4).map((s) => shorten(s, 320));
}
