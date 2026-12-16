import { SKILL_FIELD } from '../shared/skills.ts';

/** Skills with a logo of their own in public/logos.svg. The rest use the icon for their kind of work. */
const LOGOS: Record<string, string> = {
  JavaScript: 'javascript', TypeScript: 'typescript', Python: 'python', Java: 'openjdk', Kotlin: 'kotlin', 'C++': 'cplusplus', PHP: 'php', Ruby: 'ruby', Rust: 'rust', Scala: 'scala', Dart: 'dart',
  Go: 'go', C: 'c', R: 'r', Swift: 'swift', HTML: 'html5', CSS: 'css', React: 'react', 'React Native': 'react', 'Next.js': 'nextdotjs', Vue: 'vuedotjs', Angular: 'angular', Svelte: 'svelte',
  Flutter: 'flutter', Android: 'android', iOS: 'ios', 'Node.js': 'nodedotjs', Express: 'express', Django: 'django', Flask: 'flask', FastAPI: 'fastapi', Spring: 'spring', '.NET': 'dotnet',
  Laravel: 'laravel', GraphQL: 'graphql', PostgreSQL: 'postgresql', MySQL: 'mysql', MongoDB: 'mongodb', Redis: 'redis', Firebase: 'firebase', Supabase: 'supabase', Elasticsearch: 'elasticsearch',
  'Google Cloud': 'googlecloud', Docker: 'docker', Kubernetes: 'kubernetes', Terraform: 'terraform', Ansible: 'ansible', Linux: 'linux', Kafka: 'apachekafka', RabbitMQ: 'rabbitmq', Selenium: 'selenium',
  Cypress: 'cypress', Jest: 'jest', WordPress: 'wordpress', Figma: 'figma', Unity: 'unity', Git: 'git', PyTorch: 'pytorch', TensorFlow: 'tensorflow', 'scikit-learn': 'scikitlearn', Pandas: 'pandas',
  Spark: 'apachespark', Airflow: 'apacheairflow', Snowflake: 'snowflake', Looker: 'looker', Blender: 'blender', Webflow: 'webflow', Framer: 'framer', 'Google Ads': 'googleads', 'Meta Ads': 'meta',
  'Google Analytics': 'googleanalytics', HubSpot: 'hubspot', SAP: 'sap', Notion: 'notion', Airtable: 'airtable', Zapier: 'zapier', QuickBooks: 'quickbooks', Xero: 'xero', Sage: 'sage',
  AutoCAD: 'autocad', Revit: 'autodeskrevit', 'ArcGIS/QGIS': 'qgis', 'Embedded systems': 'arduino',
};

/** Decoration: the skill's name is always written next to it. */
export const SkillLogo = ({ skill, size = 18 }: { skill: string; size?: number }) => (
  <svg className="icon" width={size} height={size} aria-hidden="true"><use href={`/logos.svg#${LOGOS[skill] ?? `field-${SKILL_FIELD.get(skill) ?? 'other'}`}`} /></svg>
);
