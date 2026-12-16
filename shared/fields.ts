/** The kinds of work we sort jobs into. */
export const FIELDS = {
  software: 'Software and IT', data: 'Data and AI', design: 'Design and creative', marketing: 'Marketing and writing', sales: 'Sales and business development', support: 'Customer support',
  admin: 'Admin and operations', finance: 'Finance and accounting', people: 'HR and recruiting', projects: 'Product and project management', education: 'Education and training', health: 'Healthcare',
  legal: 'Legal and compliance', engineering: 'Engineering and science', labelling: 'AI training and data labelling', other: 'Other work',
} as const;
export type Field = keyof typeof FIELDS;
export const FIELD_IDS = Object.keys(FIELDS) as Field[];

const is = (field: Field, ...patterns: string[]) => [field, new RegExp(`\\b(?:${patterns.join('|')})\\b`, 'i')] as const;

/** Tried in order, so the clearest titles come first: "Software Engineer, Sales Platform" is software, "Sales Engineer" is sales. */
const RULES = [
  is('labelling', 'ai train(?:er|ers|ing)', 'ai tutor', 'annotat\\w+', 'data label\\w+', '(?:ai|search|ads|model|llm) (?:evaluat\\w+|rater|quality rater)', 'evaluation specialist', 'rlhf'),
  is('admin', 'data entry', 'executive assistant', 'virtual assistant', 'administrative'),
  is('software', 'software (?:engineer\\w*|develop\\w*|architect)', 'sde', '(?:front|back)[- ]?end', 'full[- ]?stack', 'developers?', 'programmer', 'dev ?ops', 'devsecops', 'site reliability', 'sre', 'webentwickler'),
  is('data', 'machine learning', 'data (?:scien\\w+|engineer\\w*|analy\\w+|architect)', '(?:ml|ai|llm|nlp|computer vision|deep learning|analytics|bi) (?:\\w+ )?(?:engineer\\w*|research\\w*|scientist|analyst|intern)', 'business intelligence', 'statistician'),
  is('people', 'recruit\\w*', 'talent', 'human resources', 'hr', 'people (?:operations|partner|ops)', 'payroll', 'compensation', 'sourcer', 'employer brand\\w*'),
  is('legal', 'legal', 'counsel', 'lawyer', 'attorney', 'paralegal', 'compliance', 'contracts? (?:manager|specialist|administrator)', 'regulatory', 'privacy'),
  is('sales', 'sales', 'account (?:executive|manager|director)', 'business develop\\w+', 'partnerships?', 'sdr', 'bdr', 'pre-?sales', 'channel manager', 'key account', 'lead generation', 'appointment setter', 'renewals?'),
  is('finance', 'account(?:ant|ing|ants)', 'bookkeep\\w+', 'financ\\w+', 'audit\\w*', 'tax', 'controller', 'controlling', 'treasury', 'actuar\\w+', 'underwrit\\w+', 'billing', 'accounts (?:payable|receivable)', 'fp&a', 'investment', 'cfo', 'credit analyst', 'collections'),
  is('support', 'customer (?:success|support|service|care|experience)', 'technical support', 'support (?:specialist|engineer|agent|representative|analyst|associate|manager)', 'help ?desk', 'service desk', 'call cent(?:er|re)', 'chat (?:agent|support)', 'onboarding'),
  is('health', 'nurs(?:e|es|ing)', 'physician', 'doctor', 'clinical', 'clinician', 'medical', 'health ?care', 'therapist', 'psycholog\\w+', 'psychiatr\\w+', 'pharmac\\w+', 'dieti\\w+', 'nutrition\\w*', 'counsell?or', 'dental', 'veterinar\\w+', 'patient', 'social worker', 'caregiver', 'telehealth'),
  is('design', 'video editor', '(?:product|graphic|web|ux|ui|brand|visual|motion|game|interior|fashion|e-?commerce) (?:\\w+ )?designer'),
  is('marketing', 'marketing', 'seo', 'sem', 'content', 'copywrit\\w+', 'writer', 'editor', 'social media', 'communications?', 'public relations', 'pr manager', 'brand', 'growth', 'community manager', 'media buyer', 'journalist', 'translat\\w+', 'interpreter', 'locali[sz]ation', 'proofread\\w+', 'paid (?:media|social)', 'influencer', 'ppc', 'email specialist'),
  is('education', 'teach(?:er|ers|ing)', 'tutor\\w*', 'instructor', 'professor', 'lecturer', 'curriculum', 'instructional design\\w*', 'education', 'learning (?:and|&) development', 'learning designer', 'trainer', 'facilitator', 'academic', 'school', 'coach'),
  is('design', 'design(?:er|ers)?', 'ux', 'ui', 'grafikdesign', 'illustrat\\w+', 'animator', 'artist', 'art director', 'creative', 'videograph\\w+', 'photograph\\w+', 'motion graphics', '3d modell?er', 'audio', 'sound', 'voice'),
  is('projects', '(?:product|project|program|programme|delivery) (?:owner|manager|management|lead|coordinator|director|analyst)', 'product', 'scrum master', 'agile coach', 'pmo', 'business analyst', 'implementation (?:manager|consultant|specialist)'),
  is('engineering', '(?:mechanical|electrical|electronics?|civil|structural|chemical|process|manufacturing|hardware|industrial|environmental|biomedical|aerospace|energy|solar|safety|field|project|firmware|rf|geotechnical) engineer\\w*', 'scientist', 'cad', 'drafter', 'laborator\\w+', 'biolog\\w+', 'chemist\\w*', 'surveyor', 'agronom\\w+', 'gis'),
  is('software', 'engineer\\w*', 'security', 'cyber\\w*', 'cloud', 'platform', 'infrastructure', 'qa', 'tester', 'test automation', 'database', 'kubernetes', 'systems? admin\\w*', 'network', 'solutions architect', 'technical lead', 'tech lead', 'cto', 'web', 'software'),
  is('data', 'data', 'analytics', 'ai', 'llm'),
  is('admin', 'admin\\w*', 'assistant', 'operations?', 'office', 'logistics', 'supply chain', 'procurement', 'purchasing', 'coordinator', 'dispatch\\w*', 'receptionist', 'secretary', 'scheduler', 'back office', 'chief of staff', 'inventory', 'warehouse'),
] as const;

// "Physics Expert" and the like are nearly always paid work rating AI answers, whatever the subject.
const GIG_TITLE = /\b(?:expert|phd|linguist\w*|freelancers?|question author|evaluator)\b/i;
const GIG_TEXT = /\b(?:train\w*|improv\w+|evaluat\w+|teach\w*) (?:[\w-]+ ){0,4}(?:ai|llms?|language) (?:models?|systems?)\b|\bfrontier (?:ai )?(?:models?|labs?)\b|\brlhf\b|\bai training\b/i;

/** The title decides. The board's own categories are only used when the title says nothing. */
export function readField(title: string, categories: string[] = [], text = ''): Field {
  if (GIG_TITLE.test(title) && GIG_TEXT.test(text)) return 'labelling';
  for (const text of [title, categories.join(', ').replace(/-/g, ' ')]) for (const [field, find] of RULES) if (find.test(text)) return field;
  return 'other';
}
