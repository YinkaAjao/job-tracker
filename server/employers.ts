/**
 * Employers with jobs open to people in Africa that publish their vacancies through Greenhouse's, Ashby's or Lever's public feeds.
 * These are the employers' own adverts, so people apply to them directly. To add one, find its name in its careers page address.
 */
export const EMPLOYERS: { name: string; on: 'greenhouse' | 'ashby' | 'lever'; board: string }[] = [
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
