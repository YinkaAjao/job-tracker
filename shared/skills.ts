/** The skills we look for in CVs and job adverts. `general` ones are expected almost everywhere, so they count for less. */
interface Skill { name: string; find: RegExp; general?: true }

const words = (...alternatives: string[]) => new RegExp(`(?<![\\w.+#-])(?:${alternatives.join('|')})(?![\\w+#]|-(?!based|native)|\\.\\w)`, 'i');
const skill = (name: string, ...alternatives: string[]): Skill => ({ name, find: words(...(alternatives.length ? alternatives : [name])) });
const general = (name: string, ...alternatives: string[]): Skill => ({ ...skill(name, ...alternatives), general: true });

export const SKILLS: Skill[] = [
  skill('JavaScript', 'javascript', 'ecmascript', 'es6'), skill('TypeScript'), skill('Python', 'python ?[23]?(?:\\.\\d+)?'), skill('Java'), skill('Kotlin'),
  skill('C#', 'c#', 'c sharp'), skill('C++', 'c\\+\\+'), skill('PHP'), skill('Ruby', 'ruby on rails', 'ruby', 'rails'), skill('Rust'), skill('Scala'), skill('Dart'),
  // Everyday words and single letters only count with capitals, in a list or beside a programming word.
  { name: 'Go', find: /(?<![\w-])[Gg]o[Ll]ang(?!\w)|(?<![\w-])(?<!\b(?:to|the|Let's) )Go(?=\s*[,/()]| (?:and|or) [A-Z]|[ -](?:[Dd]eveloper|[Ee]ngineer|[Pp]rogramming|[Ss]ervices?|[Mm]icroservices|[Bb]ackend|[Cc]ode))|(?<=(?:Java|Python|Rust|C\+\+|C#|Ruby|Scala|Kotlin|[Ss]cript|PHP|Node(?:\.js)?)(?:,? (?:and|or) |, |\/))Go(?![\w-])/ },
  { name: 'C', find: /(?<![\w&.+-])(?<!\b(?:Series|Class|Type|Vitamin|Section|Level|Hepatitis) )C(?=\s*[,/]\s*C(?:\+\+|#)|\s+(?:and|or) C\+\+| programming)/ },
  { name: 'R', find: /(?<![\w&.+-])(?<=(?:Python|SQL|Julia|SAS|MATLAB|Stata)(?:,| or| and|\/| ,)? ?)R(?![\w&'’])|(?<![\w&.-])R(?=\s*(?:,|\/|or|and)\s*(?:Python|SQL|Julia|SAS))/ },
  { name: 'Swift', find: /(?<![\w-])Swift(?:UI)?(?![\w-])/ },
  skill('HTML', 'html5?'), skill('CSS', 'css3?', 's[ac]ss', 'tailwind(?: ?css)?'), skill('React', 'react(?:\\.?js)?(?!\\s*-?native)'), skill('React Native', 'react[ -]native'), skill('Next.js', 'next\\.?js'),
  skill('Vue', 'vue(?:\\.?js)?', 'nuxt(?:\\.?js)?'), skill('Angular', 'angular(?:js)?'), skill('Svelte', 'svelte(?:kit)?'), skill('Flutter'),
  skill('Android', 'android', 'jetpack compose'), skill('iOS', 'ios'),
  skill('Node.js', 'node(?:\\.?js)?', 'nestjs'), { name: 'Express', find: /(?<![\w-])(?:[Ee]xpress\.?js|Express(?=\s*[,/)]))/ },
  skill('Django'), skill('Flask'), skill('FastAPI', 'fast ?api'), { name: 'Spring', find: /(?<![\w-])(?:[Ss]pring ?[Bb]oot|Spring (?:Framework|MVC|Cloud))/ }, { name: '.NET', find: /(?<!\w)(?:ASP)?\.NET(?!\w)|(?<!\w)dotnet(?!\w)/i }, skill('Laravel'),
  skill('GraphQL'), skill('SQL'), skill('PostgreSQL', 'postgres(?:ql)?'), skill('MySQL', 'mysql', 'mariadb'), skill('MongoDB', 'mongo(?:db)?'), skill('Redis'), skill('Firebase', 'firebase', 'firestore'), skill('Supabase'), skill('Elasticsearch', 'elastic ?search', 'opensearch'),
  skill('AWS', 'aws', 'amazon web services'), skill('Azure'), skill('Google Cloud', 'gcp', 'google cloud(?: platform)?'), skill('Docker'), skill('Kubernetes', 'kubernetes', 'k8s'), skill('Terraform'), skill('Ansible'), skill('Linux', 'linux', 'ubuntu'), skill('Kafka', '(?:apache )?kafka'), skill('RabbitMQ'),
  skill('Machine learning', 'machine[ -]learning', 'deep learning', 'ml'), skill('PyTorch'), skill('TensorFlow', 'tensorflow', 'keras'), skill('scikit-learn', 'scikit[ -]learn', 'sklearn'), skill('Pandas', 'pandas', 'numpy'), skill('LLMs', 'llms?', 'large language models?', 'langchain', 'rag'), skill('Computer vision', 'computer vision', 'opencv'),
  skill('Spark', 'apache spark', 'pyspark'), skill('Airflow', '(?:apache )?airflow'), skill('dbt'), skill('Snowflake'), skill('Power BI', 'power ?bi'), skill('Tableau'),
  skill('Selenium'), skill('Cypress'), skill('Playwright'), { name: 'Jest', find: /(?<!\w)(?:Jest|Vitest)(?!\w)/ }, skill('WordPress'), skill('Figma'), skill('Unity', 'unity ?3d', 'unity engine'),
  general('Git', 'git', 'github(?! actions)', 'gitlab(?! ci)'), general('CI/CD', 'ci ?/ ?cd', 'continuous (?:integration|delivery|deployment)', 'github actions', 'gitlab ci', 'jenkins'),
  general('REST APIs', 'rest(?:ful)? ?apis?', 'restful(?: (?:web )?services?)?'), general('Microservices', 'micro-?services?'), general('Automated testing', 'unit tests?', 'unit testing', 'automated tests?', 'automated testing', 'test automation', 'tdd', 'integration tests?'), general('Agile', 'agile', 'scrum'),
];

const GENERAL = new Set(SKILLS.filter((s) => s.general).map((s) => s.name));
export const SKILL_NAMES = SKILLS.map((s) => s.name);
export const isGeneral = (name: string) => GENERAL.has(name);

/** Knowing the first means you also know the rest. */
const IMPLIES: Record<string, string[]> = {
  TypeScript: ['JavaScript'], React: ['JavaScript'], 'React Native': ['React', 'JavaScript'], 'Next.js': ['React', 'JavaScript'], Vue: ['JavaScript'], Angular: ['TypeScript', 'JavaScript'], 'Node.js': ['JavaScript'], Express: ['Node.js', 'JavaScript'],
  Flutter: ['Dart'], Django: ['Python'], Flask: ['Python'], FastAPI: ['Python'], Laravel: ['PHP'], Spring: ['Java'], PostgreSQL: ['SQL'], MySQL: ['SQL'],
  PyTorch: ['Machine learning'], TensorFlow: ['Machine learning'], 'scikit-learn': ['Machine learning'],
};

export const findSkills = (text: string) => SKILLS.filter((s) => s.find.test(text)).map((s) => s.name);

export interface Requirements {
  /** Skills asked for in their own right. */
  skills: string[];
  /** Either-or lists, such as "Java, Go or Python", where any one will do. */
  choices: string[][];
}

const GLOBAL = SKILLS.map((s) => ({ name: s.name, find: new RegExp(s.find.source, s.find.flags + 'g') }));
const JOINED = /^[^\S\n]*(?:[,/]|,?[^\S\n]*(?:and\/)?or)[^\S\n]*$/i;
const OR_SIMILAR = /^[^\S\n]*,?[^\S\n]+or (?:similar|equivalent|comparable|another|other)\b/i;
const ONE_OF = /\b(?:one|any)(?: or more)? of\b[^.\n]{0,30}$/i;

export function readRequirements(text: string): Requirements {
  const spans = GLOBAL.flatMap(({ name, find }) => [...text.matchAll(find)].map((m) => ({ name, from: m.index, to: m.index + m[0].length }))).sort((a, b) => a.from - b.from || b.to - a.to);
  const runs: (typeof spans)[] = [];
  for (const span of spans) {
    const run = runs.at(-1), last = run?.at(-1);
    if (last && span.from < last.to) continue;
    if (last && JOINED.test(text.slice(last.to, span.from))) run!.push(span); else runs.push([span]);
  }
  const alone = new Set<string>(), choices: string[][] = [];
  for (const run of runs) {
    const names = [...new Set(run.map((s) => s.name))];
    const offered = run.some((s, i) => i > 0 && /or/i.test(text.slice(run[i - 1]!.to, s.from))) || OR_SIMILAR.test(text.slice(run.at(-1)!.to, run.at(-1)!.to + 40)) || ONE_OF.test(text.slice(Math.max(0, run[0]!.from - 60), run[0]!.from));
    if (names.length > 1 && offered) choices.push(names); else for (const n of names) alone.add(n);
  }
  // A list is already settled if the advert asks for one of its skills elsewhere, or repeats it.
  const seen = new Set<string>();
  const open = choices.sort((a, b) => a.length - b.length).filter((names) => {
    const key = [...names].sort().join();
    if (names.some((n) => alone.has(n)) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { skills: SKILL_NAMES.filter((n) => alone.has(n)), choices: open };
}

export function withImplied(skills: Iterable<string>): Set<string> {
  const all = new Set(skills);
  for (const s of [...all]) for (const implied of IMPLIES[s] ?? []) all.add(implied);
  return all;
}
