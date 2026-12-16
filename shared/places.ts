/** Where a job accepts people from, as two-letter country codes. `*` means anywhere; null means the advert doesn't say. */
export type Places = string[] | null;

const REGIONS = {
  africa: 'DZ AO BJ BW BF BI CM CV CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW',
  eu: 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE',
  otherEurope: 'GB CH NO IS LI AL AD BA BY MC MD ME MK RS SM UA XK',
  middleEast: 'AE SA QA KW BH OM IL JO LB TR IQ',
  asia: 'IN PK BD LK NP CN JP KR TW HK SG MY ID PH TH VN KH MM MN KZ UZ GE AM AZ AE SA QA IL TR',
  oceania: 'AU NZ FJ PG',
  northAmerica: 'US CA',
  latam: 'MX BR AR CL CO PE UY PY BO EC VE CR PA GT HN SV NI DO PR CU JM TT',
};
type Region = keyof typeof REGIONS;
const codes = (...names: Region[]) => [...new Set(names.flatMap((n) => REGIONS[n].split(' ')))];

const ALIASES = new Map<string, string[]>(Object.entries({
  anywhere: ['*'], worldwide: ['*'], global: ['*'], everywhere: ['*'], 'anywhere in the world': ['*'],
  africa: codes('africa'), 'sub-saharan africa': codes('africa'), eu: codes('eu'), 'european union': codes('eu'), europe: codes('eu', 'otherEurope'), eea: codes('eu', 'otherEurope'),
  emea: codes('africa', 'eu', 'otherEurope', 'middleEast'), 'middle east': codes('middleEast'), mena: codes('middleEast'), asia: codes('asia'), apac: codes('asia', 'oceania'), 'asia pacific': codes('asia', 'oceania'), oceania: codes('oceania'),
  'north america': codes('northAmerica'), latam: codes('latam'), 'latin america': codes('latam'), 'south america': codes('latam'), americas: codes('northAmerica', 'latam'),
  amer: codes('northAmerica', 'latam'), 'northeast asia': ['CN', 'JP', 'KR', 'TW', 'HK', 'MN'], 'southeast asia': ['SG', 'MY', 'ID', 'PH', 'TH', 'VN', 'KH', 'MM'], 'republic of ireland': ['IE'], 'united states of america': ['US'],
  usa: ['US'], us: ['US'], 'u.s.': ['US'], america: ['US'], uk: ['GB'], 'u.k.': ['GB'], england: ['GB'], scotland: ['GB'], 'great britain': ['GB'], uae: ['AE'], turkey: ['TR'], 'czech republic': ['CZ'], korea: ['KR'], 'ivory coast': ['CI'], congo: ['CG'], drc: ['CD'], 'dr congo': ['CD'], deutschland: ['DE'],
  'east africa': ['RW', 'KE', 'UG', 'TZ', 'BI', 'ET', 'SS', 'SO', 'DJ', 'ER'], 'west africa': codes('africa').filter((c) => 'BJ BF CV CI GM GH GN GW LR ML MR NE NG SN SL TG'.includes(c)),
  // Adverts for work in these cities often leave out the country.
  kigali: ['RW'], huye: ['RW'], musanze: ['RW'], rubavu: ['RW'], nairobi: ['KE'], mombasa: ['KE'], kisumu: ['KE'], kampala: ['UG'], 'dar es salaam': ['TZ'], arusha: ['TZ'], bujumbura: ['BI'], 'addis ababa': ['ET'], goma: ['CD'], kinshasa: ['CD'],
  lagos: ['NG'], abuja: ['NG'], ibadan: ['NG'], accra: ['GH'], kumasi: ['GH'], abidjan: ['CI'], dakar: ['SN'], lusaka: ['ZM'], lilongwe: ['MW'], harare: ['ZW'], johannesburg: ['ZA'], 'cape town': ['ZA'], pretoria: ['ZA'], durban: ['ZA'], cairo: ['EG'], casablanca: ['MA'], rabat: ['MA'], tunis: ['TN'],
}));

const english = new Intl.DisplayNames(['en'], { type: 'region' });
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").toLowerCase().trim();

/** Every country you can pick in the profile. */
export const COUNTRIES = codes(...(Object.keys(REGIONS) as Region[]))
  .map((code) => ({ code, name: english.of(code)! })).sort((a, b) => a.name.localeCompare(b.name));
const BY_NAME = new Map(COUNTRIES.map((c) => [plain(c.name), c.code]));

export const countryName = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code;

// Places that name no country. Only used when nothing clearer is found, because "MA" can also be Morocco.
const IN_US = /\b(?:US|USA|U\.S\.|United States)(?![\w.])|, ?(?:AL|AK|AZ|AR|CA|CO|CT|FL|GA|HI|ID|IL|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b|\b(?:Alabama|Arizona|California|Colorado|Connecticut|Florida|Illinois|Indiana|Iowa|Kansas|Kentucky|Maryland|Massachusetts|Michigan|Minnesota|Missouri|Nevada|New Jersey|New York|North Carolina|Ohio|Oklahoma|Oregon|Pennsylvania|Tennessee|Texas|Utah|Virginia|Wisconsin|Washington|Bay Area|San Francisco|Los Angeles|Seattle|Boston|Chicago|Austin|Denver|Atlanta)\b/;
const CITIES: [RegExp, string][] = [[/\b(?:Berlin|Munich|München|Hamburg|Cologne|Frankfurt)\b/, 'DE'], [/\bLondon\b/, 'GB'], [/\bParis\b/, 'FR'], [/\bAmsterdam\b/, 'NL'], [/\b(?:Toronto|Vancouver|Montreal)\b/, 'CA'], [/\b(?:Bangalore|Bengaluru|Mumbai|Delhi|Hyderabad|Pune)\b/, 'IN'], [/\bTel Aviv\b/, 'IL'], [/\b(?:Sydney|Melbourne)\b/, 'AU']];

const ONLY_US = /\b(?:(?:security|secret|public trust|government|federal|dod|ts\/sci)[\w /()-]{0,20}clearance|(?:must be|require[sd]?|only) (?:an? )?(?:u\.?s\.?|united states) citizen\w*|(?:u\.?s\.?|united states) citizenship (?:is )?required|(?:authori[sz]ed|authori[sz]ation|eligible|eligibility|right) to work in the (?:u\.?s\b|united states))/i;

/** What the rest of the advert says about where you must live, for adverts whose location is just "Remote". */
export function placesFromAdvert(title: string, text: string): Places {
  // "Math Tutor (Remote in US, Part-Time)" or "Account Manager - Costa Rica"
  const parts = [...title.matchAll(/[(（[]([^)）\]]+)/g)].map((m) => m[1]!), last = title.split(/\s[-–—]\s/).slice(1).at(-1);
  return readPlaces([...parts, ...(last ? [last] : [])].flatMap((p) => p.split(/[,;/|]/))) ?? (ONLY_US.test(text) ? ['US'] : null);
}

export function readPlaces(raw: string | string[]): Places {
  const found = new Set<string>();
  for (const part of Array.isArray(raw) ? raw : raw.split(/[,;/|•():]|\s+(?:and|or)\s+|\s+-\s+/)) {
    const name = plain(part).replace(/\b(?:only|remote|residents?|based)\b/g, '').replace(/^[\s:–-]+|[\s:–-]+$/g, '').replace(/^(?:in|from) (?:the )?/, '');
    for (const code of ALIASES.get(name) ?? [BY_NAME.get(name)]) if (code) found.add(code);
  }
  const text = Array.isArray(raw) ? raw.join('; ') : raw;
  // "US time zones" is about hours, and "US + International" isn't only the US.
  if (!found.size && !/\binternational\b|time ?zones?/i.test(text)) {
    if (IN_US.test(text)) found.add('US');
    for (const [city, code] of CITIES) if (city.test(text)) found.add(code);
  }
  return found.size ? [...found] : null;
}

export type Access = 'open' | 'unstated' | 'closed';

/** Can someone in this country apply without moving? */
export function access(job: { places: Places; remote: boolean }, country: string): Access {
  if (!job.places) return job.remote ? 'unstated' : 'closed';
  return job.places.includes(country) || (job.remote && job.places.includes('*')) ? 'open' : 'closed';
}
