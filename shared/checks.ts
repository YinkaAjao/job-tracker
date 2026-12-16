import { PASTED, type Job, type Level } from './match.ts';

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const NUMBER = `(\\d{1,2}|${WORDS.slice(1).join('|')})(?:\\s*\\([\\w\\s]{1,8}\\))?`;
const RANGE = '(?:\\s*(?:-|–|to)\\s*\\d{1,2})?';
const YEARS = [
  // "3 years of relevant experience"
  `\\b${NUMBER}\\s*\\+?${RANGE}\\s*\\+?\\s*years?['’]?\\s+(?:of\\s+)?(?:[\\w-]+\\s+){0,4}experience`,
  // "5+ years in accounting", but not "18+ years old"
  `\\b${NUMBER}\\s*\\+${RANGE}\\s*years?\\b(?!['’]?\\s+(?:old|of age))`,
  // "at least 3 years in", "3–5 years in"
  `\\b(?:at least|minimum(?: of)?|min\\.?)\\s+${NUMBER}${RANGE}\\s*years?\\s+(?:of|in|as|with|working)\\b`,
  `\\b${NUMBER}\\s*(?:-|–|to)\\s*\\d{1,2}\\s*years?\\s+(?:of|in|as)\\b`,
  // "experience: 3 years"
  `\\bexperience(?:\\s+of|:)\\s*(?:at least|a minimum of|minimum|over)?\\s*${NUMBER}\\s*\\+?\\s*years?\\b`,
].map((p) => new RegExp(p, 'i'));
/** More than this is nearly always the company describing itself. */
const MOST_YEARS = 15;
// Only a plain statement counts: "AI experience is not required" says nothing about the rest.
const NONE_NEEDED = /\bno (?:prior |previous |work |working |professional )*experience (?:is )?(?:needed|required|necessary)\b|(?:^|[.\n•(] ?)(?:(?:prior|previous|work) )?experience (?:is )?not (?:needed|required|necessary)\b/i;

/** The years of experience an advert asks for, or null if it doesn't say. */
export function yearsAsked(text: string): number | null {
  const found = YEARS.map((p) => p.exec(text)).filter((m) => m !== null).sort((a, b) => a.index - b.index);
  for (const match of found) {
    const word = match[1]!.toLowerCase(), years = WORDS.includes(word) ? WORDS.indexOf(word) : Number(word);
    if (years <= MOST_YEARS) return years;
  }
  return NONE_NEEDED.test(text) ? 0 : null;
}

const FEE = '(?:registration|application|processing|recruitment|clearance|interview|training|medical|uniform|refundable|non-refundable|admin(?:istration)?|security)\\s+(?:fees?|charges?|deposit)';
const AMOUNT = '(?:(?:rwf|frw|ksh|kes|ugx|tzs|ngn|usd|[$€£₦])\\s*\\d|\\d[\\d,. ]*(?:rwf|frw|ksh|kes|ugx|tzs|ngn|usd|francs?|shillings?|naira|dollars?)\\b)';
const MONEY = [
  // "Applicants must pay a registration fee", "kindly send the training fee"
  new RegExp(`\\b(?:you|applicants?|candidates?|must|required to|kindly|please|should)\\b[^.\\n]{0,40}\\b(?:pay|send|deposit|transfer)\\b[^.\\n]{0,40}\\b${FEE}`, 'i'),
  // "Registration fee: 5,000 RWF"
  new RegExp(`\\b${FEE}\\s*(?:of|is|:|=|-|–)?\\s*${AMOUNT}`, 'i'),
  new RegExp(`\\b(?:pay|send|deposit)\\s+${AMOUNT}[^.\\n]{0,60}\\b(?:register|secure|reserve|confirm|process)\\b`, 'i'),
];
const DENIAL = /\b(?:no|not|never|don['’]?t|doesn['’]?t|won['’]?t|without|free of charge|beware|scams?|fraud\w*|report)\b/i;

/** The sentence asking applicants for money, if there is one. Warnings about scams don't count. */
export function moneyRequest(text: string): string | null {
  const sentences = text.split(/\n|(?<=[.!?])\s+/).map((s) => s.trim());
  return sentences.find((s) => !DENIAL.test(s) && MONEY.some((m) => m.test(s)))?.slice(0, 300) ?? null;
}

/** Days after which an advert may well be filled. */
export const OLD = 45;
/** More than someone starting out is likely to have. */
const EXPERIENCED = 3;

export interface Warning { kind: 'money' | 'experience' | 'old'; text: string }

export function warnings(job: Pick<Job, 'source' | 'level' | 'years' | 'asksMoney' | 'postedAt'>, level: Level, today: string): Warning[] {
  const out: Warning[] = [];
  if (job.asksMoney) out.push({ kind: 'money', text: 'Asks you to pay, so it may be a scam' });
  if (job.years !== null && job.years >= EXPERIENCED) {
    if (job.level === 'entry') out.push({ kind: 'experience', text: `Looks entry level, but asks for ${job.years}+ years of experience` });
    else if (level === 'entry') out.push({ kind: 'experience', text: `Asks for ${job.years}+ years of experience` });
  }
  const age = Math.floor((Date.parse(today) - Date.parse(job.postedAt)) / 86_400_000);
  // For a pasted advert we only know when it was pasted.
  if (job.source !== PASTED && age >= OLD) out.push({ kind: 'old', text: `Listed for ${age < 60 ? `${Math.floor(age / 7)} weeks` : `${Math.floor(age / 30)} months`}, so they may not be hiring right now` });
  return out;
}

/** Suits someone with little or no experience, going by what the advert says. */
export const isStarter = (job: Pick<Job, 'level' | 'years'>) => job.level === 'entry' && (job.years ?? 0) <= 1;
