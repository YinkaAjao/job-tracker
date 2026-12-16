import type { System } from './companies.ts';

interface Board { name: string; on: System; board: string }

/**
 * Employers with jobs open to people in Africa that publish their vacancies through Greenhouse's, Ashby's or Lever's public feeds.
 * The app finds most employers by itself, and people can add more. These are always read in full.
 */
export const EMPLOYERS: Board[] = [
  { name: 'African Leadership University', on: 'greenhouse', board: 'alu' }, { name: 'One Acre Fund', on: 'greenhouse', board: 'oneacrefund' }, { name: 'Zipline', on: 'greenhouse', board: 'flyzipline' }, { name: 'ALX Africa', on: 'greenhouse', board: 'alxafrica' }, { name: 'Teach For All', on: 'greenhouse', board: 'teachforall' },
  { name: 'GiveDirectly', on: 'greenhouse', board: 'givedirectly' }, { name: 'Educate!', on: 'greenhouse', board: 'educate' }, { name: 'Raising The Village', on: 'greenhouse', board: 'raisingthevillage' }, { name: 'IDinsight', on: 'ashby', board: 'idinsight' },
  { name: 'Moniepoint', on: 'greenhouse', board: 'moniepoint' }, { name: 'Jumia', on: 'greenhouse', board: 'jumia' }, { name: 'M-KOPA', on: 'ashby', board: 'm-kopa' }, { name: 'Equal Experts', on: 'greenhouse', board: 'equalexperts' },
  { name: 'Ozow', on: 'ashby', board: 'ozow' }, { name: 'Luno', on: 'greenhouse', board: 'luno' }, { name: 'OfferZen', on: 'greenhouse', board: 'offerzen' }, { name: 'Entersekt', on: 'greenhouse', board: 'entersekt' },
  // Remote employers that hire across EMEA or worldwide.
  { name: 'Canonical', on: 'greenhouse', board: 'canonical' }, { name: 'Sporty Group', on: 'greenhouse', board: 'sportygroup' }, { name: 'OKX', on: 'greenhouse', board: 'okx' }, { name: 'Alpaca', on: 'greenhouse', board: 'alpaca' },
  { name: 'Consensys', on: 'greenhouse', board: 'consensys' }, { name: 'vCluster Labs', on: 'ashby', board: 'vclusterlabs' }, { name: 'Boosta', on: 'greenhouse', board: 'boosta' }, { name: 'RemotePeople', on: 'greenhouse', board: 'remotepeople' },
  { name: 'Kayzen', on: 'greenhouse', board: 'kayzen' }, { name: 'Defuse Labs', on: 'greenhouse', board: 'defuselabs' },
  { name: 'Supabase', on: 'ashby', board: 'supabase' }, { name: 'Wikimedia Foundation', on: 'greenhouse', board: 'wikimedia' }, { name: 'GitLab', on: 'greenhouse', board: 'gitlab' }, { name: 'Grafana Labs', on: 'greenhouse', board: 'grafanalabs' },
  { name: 'Mozilla', on: 'greenhouse', board: 'mozilla' }, { name: 'Netlify', on: 'greenhouse', board: 'netlify' }, { name: 'GiveWell', on: 'greenhouse', board: 'givewell' }, { name: 'Superside', on: 'lever', board: 'superside' },
  { name: 'Offchain Labs', on: 'lever', board: 'offchainlabs' }, { name: 'Oyster', on: 'ashby', board: 'oyster' }, { name: 'Circle', on: 'ashby', board: 'circle' }, { name: 'Buffer', on: 'ashby', board: 'buffer' },
];

/** Found by the app's own search in December 2026. Included so a new database doesn't start from nothing. */
export const STARTERS: Board[] = [
  { name: 'EDB', on: 'greenhouse', board: 'edb' }, { name: 'Metabase', on: 'lever', board: 'metabase' }, { name: 'TRM Labs', on: 'ashby', board: 'trm-labs' }, { name: 'ClickHouse', on: 'ashby', board: 'clickhouse' },
  { name: 'RevenueCat', on: 'ashby', board: 'revenuecat' }, { name: 'Amplemarket', on: 'greenhouse', board: 'amplemarket' }, { name: 'Customer.io', on: 'greenhouse', board: 'customerio' }, { name: 'Deepgram', on: 'ashby', board: 'deepgram' },
  { name: 'Akuity', on: 'greenhouse', board: 'akuity' }, { name: 'Fivetran', on: 'greenhouse', board: 'fivetran' }, { name: 'Flex', on: 'greenhouse', board: 'flex' }, { name: 'Hercules', on: 'ashby', board: 'hercules' },
  { name: 'Kyra', on: 'ashby', board: 'kyra' }, { name: 'Onapsis', on: 'greenhouse', board: 'onapsis' }, { name: 'VaynerMedia', on: 'greenhouse', board: 'vaynermedia' }, { name: 'ClinChoice', on: 'greenhouse', board: 'clinchoice' },
  { name: 'Clipboard', on: 'ashby', board: 'clipboard' }, { name: 'EverAI', on: 'ashby', board: 'everai' }, { name: 'LaunchDarkly', on: 'greenhouse', board: 'launchdarkly' }, { name: 'MinIO', on: 'greenhouse', board: 'minio' },
  { name: 'Neo4j', on: 'greenhouse', board: 'neo4j' }, { name: 'Orion Innovation', on: 'greenhouse', board: 'orioninnovation' }, { name: 'Panopto', on: 'lever', board: 'panopto' }, { name: 'Smartling', on: 'greenhouse', board: 'smartling' },
  { name: 'Taptap Send', on: 'ashby', board: 'taptapsend' }, { name: 'Veriff', on: 'greenhouse', board: 'veriff' }, { name: 'WeTravel', on: 'ashby', board: 'wetravel' }, { name: 'IonQ', on: 'greenhouse', board: 'ionq' },
  { name: 'Ocado Group', on: 'greenhouse', board: 'ocadogroup' }, { name: 'Welo Global', on: 'lever', board: 'weloglobal' },
];
