export interface Pasted { title: string; company: string; location: string; link: string; /** YYYY-MM-DD, or empty. */ closesOn: string }

/** WhatsApp marks bold text with asterisks. */
export const unmark = (text: string) => text.replace(/\r/g, '').replace(/\*(?=\S)([^*\n]+?)(?<=\S)\*/g, '$1');

const LABEL = {
  title: /^(?:job title|position(?: title)?|role|vacancy|post(?: title)?|title|job)\s*[:：–-]\s*(.+)$/im,
  company: /^(?:company(?: name)?|employer|organi[sz]ation|hiring (?:company|organi[sz]ation)|institution)\s*[:：–-]\s*(.+)$/im,
  location: /^(?:(?:job |work |duty )?(?:location|station)|place of work|based in|where)\s*[:：–-]\s*(.+)$/im,
};
const DEADLINE = /(?:deadline|clos(?:es|ing)(?: date)?|apply (?:by|before)|not later than|no later than|on or before|until)\b[^\n]{0,40}?(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}(?:st|nd|rd|th)?(?: of)? [A-Za-z]{3,9},? \d{4}|[A-Za-z]{3,9} \d{1,2}(?:st|nd|rd|th)?,? \d{4})/i;

function readDate(text: string): string {
  if (/^\d{4}-/.test(text)) return text;
  // Rwandan adverts write the day first.
  const slashed = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const time = slashed ? Date.UTC(Number(slashed[3]), Number(slashed[2]) - 1, Number(slashed[1])) : Date.parse(`${text.replace(/(\d)(?:st|nd|rd|th)\b/i, '$1').replace(/ of /i, ' ').replace(/,/g, '')} UTC`);
  return Number.isNaN(time) ? '' : new Date(time).toISOString().slice(0, 10);
}

const clean = (s: string | undefined, max: number) => (s ?? '').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}([]+|[\s:–-]+$/gu, '').slice(0, max);

/** A first guess at the details of a pasted advert. The person checks them before saving. */
export function readPasted(raw: string): Pasted {
  const text = unmark(raw), lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const first = lines.find((l) => /\p{L}/u.test(l) && l.length < 120 && !/^(?:https?:|we(?:['’]re| are) hiring|vacanc|job (?:alert|opportunity|vacancy|announcement|description|advert)|hiring|urgent)/i.test(l)) ?? '';
  // "Accountant at Umoja Pay", "Umoja Pay is hiring an Accountant"
  const at = /^(.{3,90}?)\s+(?:at|@)\s+(.{2,80})$/i.exec(clean(first, 200)), hiring = /^([\p{Lu}\d][^.\n]{1,60}?)\s+(?:is|are) (?:currently )?(?:hiring|looking for|seeking|recruiting)(?: for)?\s+(?:an? |the )?(?:position of )?([^.,\n]{3,90})/mu.exec(text);
  const place = clean(LABEL.location.exec(text)?.[1], 120);
  return {
    title: clean(LABEL.title.exec(text)?.[1] ?? at?.[1] ?? hiring?.[2] ?? first, 160),
    company: clean(LABEL.company.exec(text)?.[1] ?? at?.[2] ?? hiring?.[1], 120),
    location: place || (/\bkigali\b/i.test(text) ? 'Kigali, Rwanda' : ''),
    link: /https?:\/\/[^\s<>"')\]]+/i.exec(text)?.[0].replace(/[.,;]+$/, '') ?? '',
    closesOn: readDate(DEADLINE.exec(text)?.[1] ?? ''),
  };
}

export const isRemote = (title: string, location: string) => /\b(?:remote|work from home|home[- ]based)\b/i.test(`${title} ${location}`) && !/\b(?:not remote|hybrid)\b/i.test(location);
