import type {
  AssetClass,
  Certainty,
  CountryCode,
  Currency,
  FeedKind,
  FlowCategory,
  LiquidityTier,
  ValuationMethod,
} from './types';

export const CURRENCY_NAME: Record<Currency, string> = {
  JPY: '円',
  USD: '米ドル',
  EUR: 'ユーロ',
  GBP: '英ポンド',
  SGD: 'シンガポールドル',
};

/** 切り替えボタンなど、短く書きたいところ */
export const CURRENCY_SHORT: Record<Currency, string> = {
  JPY: '円',
  USD: 'ドル',
  EUR: 'ユーロ',
  GBP: 'ポンド',
  SGD: 'SGドル',
};

export const CURRENCY_SYMBOL: Record<Currency, string> = {
  JPY: '¥',
  USD: '$',
  EUR: '€',
  GBP: '£',
  SGD: 'S$',
};

export const COUNTRY_NAME: Record<CountryCode, string> = {
  JP: '日本',
  US: '米国',
  SG: 'シンガポール',
  FR: 'フランス',
  GB: '英国',
  DE: 'ドイツ',
  EU: '欧州（複数国）',
  CH: 'スイス',
};

export const CLASS_NAME: Record<AssetClass, string> = {
  family_business: '家業の事業会社株式',
  real_estate: '不動産',
  listed_equity: '上場株式',
  bond: '債券',
  fund: 'ファンド（非上場）',
  private_company: '非上場会社',
  cash: '現金・預金',
  other: '美術品・その他',
};

/** 表の列見出しなど、狭いところ */
export const CLASS_SHORT: Record<AssetClass, string> = {
  family_business: '家業の株式',
  real_estate: '不動産',
  listed_equity: '上場株式',
  bond: '債券',
  fund: 'ファンド',
  private_company: '非上場会社',
  cash: '現金・預金',
  other: '美術品ほか',
};

export const CLASS_ORDER: readonly AssetClass[] = [
  'family_business',
  'real_estate',
  'listed_equity',
  'bond',
  'fund',
  'private_company',
  'cash',
  'other',
];

export const TIER_NAME: Record<LiquidityTier, string> = {
  today: '当日',
  week: '1週間以内',
  year: '1年以内',
  long: '1年超',
  hold: '売却しない',
};

export const TIER_ORDER: readonly LiquidityTier[] = ['today', 'week', 'year', 'long', 'hold'];

export const METHOD_NAME: Record<ValuationMethod, string> = {
  balance: '残高',
  market: '時価',
  nav: '基準価額',
  appraisal: '鑑定評価',
  last_round: '直近の取引価格',
  book: '純資産価額',
};

/** 表の中で使う短い名前 */
export const METHOD_SHORT: Record<ValuationMethod, string> = {
  balance: '残高',
  market: '時価',
  nav: '基準価額',
  appraisal: '鑑定',
  last_round: '取引価格',
  book: '純資産',
};

export const CERTAINTY_NAME: Record<Certainty, string> = {
  confirmed: '確定',
  scheduled: '予定',
  expected: '見込み',
};

export const FEED_NAME: Record<FeedKind, string> = {
  api: 'API（自動）',
  swift: 'SWIFT明細（自動）',
  csv: '明細CSV（手で取り込み）',
  pdf: '明細PDF（手で取り込み）',
  manual: '鑑定書・決算書から手入力',
};

export const CATEGORY_NAME: Record<FlowCategory, string> = {
  dividend: '配当',
  rent: '賃料',
  interest: '利払い',
  maturity: '償還',
  distribution: '分配',
  tax: '税金',
  capital_call: '払込請求',
  loan: '借入',
  operating: '運営費',
  education: '学費',
  family: '家族',
  donation: '寄付',
  maintenance: '管理・修繕',
  investment: '投資',
  fx: '両替',
};
