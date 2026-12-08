// デモ用の架空データ。創業者・早瀬 遥（38歳）の資産を、
// 自社株が急落して追加担保を求められた朝（2026年12月8日 7:30 東京）の時点で表す。
// 実在の人物・企業・金融機関とは関係ありません。金額は現地通貨。

import type {
  ApprovalRequest,
  Blackout,
  CashFlow,
  CreditLine,
  Currency,
  Dataset,
  FxRates,
  Holder,
  Holding,
  Institution,
  Liability,
  Policy,
  Scene,
  SecuredLoan,
  StockQuote,
} from '../domain/types';

export const AS_OF = '2026-12-08';
export const AS_OF_TIME = '2026-12-08T07:30';
export const AS_OF_NY = '2026-12-07T17:30';

/** 想定の為替レート（1単位あたりの円） */
export const FX: FxRates = { JPY: 1, USD: 152.4, EUR: 163.2, GBP: 194.6, SGD: 114.1 };

/** 次の投資委員会 */
export const NEXT_COMMITTEE = '2026-12-11';

export const PERSONA = {
  name: '早瀬 遥',
  seal: '早瀬',
  role: '本人',
  office: 'ハヤセ資産管理株式会社',
};

const OKU = 1e8; // 円の「億」
const M = 1e6; // 外貨の「百万」

export const STOCK: StockQuote = {
  name: '創業した会社の株式',
  exchange: '米国ナスダック',
  currency: 'USD',
  prevClose: 78.05,
  close: 64.0,
  closedAt: { tokyo: '2026-12-08T06:00', ny: '2026-12-07T16:00' },
  sharesHeld: 147 * M,
  sharesOutstanding: 700 * M,
};

export const BLACKOUT: Blackout = {
  from: '2026-12-01',
  to: '2027-01-29',
  reason: '決算発表（1月28日）の前後の売買禁止期間',
};

export const SCENE: Scene = {
  title: '自社株の急落と、追加担保の要求',
  cause: 'AIの輸出規制のニュース',
  fxCutoff: { tokyo: '2026-12-08T15:00', ny: '2026-12-08T01:00' },
};

export const HOLDERS: Holder[] = [
  { id: 'self', name: '早瀬 遥（本人）', short: '本人', kind: 'person', usableByOffice: true, note: '創業者。会長兼CEO。株を担保にした借入の借り手。' },
  {
    id: 'office_jp',
    name: 'ハヤセ資産管理株式会社（東京）',
    short: '資産管理会社',
    kind: 'company',
    usableByOffice: true,
    note: 'CFOの宮田ほか4人。円と欧州の資産、研究所のビルを持つ。',
  },
  { id: 'llc_us', name: 'Hayase Holdings LLC（米国）', short: '米国LLC', kind: 'company', usableByOffice: true, note: 'ベンチャーファンドとスタートアップへの出資を持つ。' },
  { id: 'office_sg', name: 'Hayase Ventures Pte. Ltd.（シンガポール）', short: 'シンガポール法人', kind: 'company', usableByOffice: true, note: 'アジアへの出資と不動産を持つ。' },
  { id: 'foundation', name: '早瀬財団（慈善）', short: '財団', kind: 'foundation', usableByOffice: false, note: '寄付と助成のためにだけ使える。' },
  { id: 'trust', name: '娘のための信託', short: '娘の信託', kind: 'trust', usableByOffice: false, note: '娘の教育と生活のためにだけ使える。' },
];

export const INSTITUTIONS: Institution[] = [
  { id: 'I1', name: '米国のプライベートバンクA', type: 'プライベートバンク（借入の貸し手）', city: 'ニューヨーク', country: 'US', feed: 'api', cadence: '毎日（米国の取引終了後）', lastUpdated: '2026-12-08T07:10' },
  { id: 'I2', name: '米国の銀行B', type: '商業銀行', city: 'サンフランシスコ', country: 'US', feed: 'api', cadence: '毎日', lastUpdated: '2026-12-08T07:10' },
  { id: 'I3', name: '国内信託銀行C', type: '信託銀行', city: '東京', country: 'JP', feed: 'api', cadence: '毎日 7:00', lastUpdated: '2026-12-08T07:00' },
  { id: 'I4', name: 'スイスの銀行D', type: 'プライベートバンク', city: 'チューリッヒ', country: 'CH', feed: 'swift', cadence: '毎日', lastUpdated: '2026-12-08T06:10' },
  { id: 'I5', name: '英国の銀行E', type: 'プライベートバンク', city: 'ロンドン', country: 'GB', feed: 'pdf', cadence: '毎月末', lastUpdated: '2026-11-30T23:00' },
  { id: 'I6', name: 'シンガポール銀行F', type: '商業銀行', city: 'シンガポール', country: 'SG', feed: 'csv', cadence: '毎週金曜', lastUpdated: '2026-12-04T18:00' },
  { id: 'I7', name: '直接保有', type: '登記簿・鑑定書・ファンドの報告', city: '各国', country: 'JP', feed: 'manual', cadence: '鑑定・決算のたび', lastUpdated: '2026-11-20T10:00' },
];

export const HOLDINGS: Holding[] = [
  // ── 自社株 ──────────────────────────────
  { id: 'S1', name: '自社株（借入の担保に入れている6,400万株）', assetClass: 'own_company', country: 'US', currency: 'USD', holder: 'self', institution: 'I1', value: 64 * M * STOCK.close, valuationDate: '2026-12-07', method: 'market', liquidity: 'hold', note: '株を担保にした借入（15億ドル）の担保。売買禁止期間（12月1日〜1月29日）。' },
  { id: 'S2', name: '自社株（担保に入れていない8,300万株）', assetClass: 'own_company', country: 'US', currency: 'USD', holder: 'self', institution: 'I1', value: 83 * M * STOCK.close, valuationDate: '2026-12-07', method: 'market', liquidity: 'hold', note: '売買禁止期間。売れば、市場に売りのサインとして伝わる。' },

  // ── 債券 ────────────────────────────────
  { id: 'T1', name: '米国債（1年以内の短期債が中心）', assetClass: 'bond', country: 'US', currency: 'USD', holder: 'self', institution: 'I1', value: 1200 * M, valuationDate: '2026-12-07', method: 'market', liquidity: 'week', note: '借入と同じ銀行にあり、追加の担保に回せる（価値の95%で数える）。うち1億ドルは12月31日に償還。' },
  { id: 'D2', name: '日本国債', assetClass: 'bond', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I3', value: 300 * OKU, valuationDate: '2026-12-07', method: 'market', liquidity: 'week' },

  // ── 上場株式 ─────────────────────────────
  { id: 'E1', name: '米国株式（分散）', assetClass: 'listed_equity', country: 'US', currency: 'USD', holder: 'self', institution: 'I1', value: 900 * M, valuationDate: '2026-12-07', method: 'market', liquidity: 'week', note: '借入と同じ銀行にあり、追加の担保に回せる（価値の70%で数える）。' },
  { id: 'E2', name: '日本株式（分散）', assetClass: 'listed_equity', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I3', value: 450 * OKU, valuationDate: '2026-12-07', method: 'market', liquidity: 'week' },
  { id: 'E3', name: '欧州株式（分散）', assetClass: 'listed_equity', country: 'EU', currency: 'EUR', holder: 'office_jp', institution: 'I4', value: 250 * M, valuationDate: '2026-12-07', method: 'market', liquidity: 'week' },
  { id: 'FD1', name: '財団の運用資産（株式と債券）', assetClass: 'listed_equity', country: 'US', currency: 'USD', holder: 'foundation', institution: 'I1', value: 700 * M, valuationDate: '2026-12-07', method: 'market', liquidity: 'week', note: '寄付と助成のためにだけ使える。' },
  { id: 'TR1', name: '娘の信託の運用資産（日本の株式と債券）', assetClass: 'listed_equity', country: 'JP', currency: 'JPY', holder: 'trust', institution: 'I3', value: 120 * OKU, valuationDate: '2026-12-07', method: 'market', liquidity: 'week', note: '娘の教育と生活のためにだけ使える。' },

  // ── 現金・預金 ─────────────────────────────
  { id: 'C1', name: '米ドル預金', assetClass: 'cash', country: 'US', currency: 'USD', holder: 'self', institution: 'I1', value: 165 * M, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today', note: '借入と同じ銀行。返済にすぐ回せる。' },
  { id: 'C2', name: '米ドル当座預金', assetClass: 'cash', country: 'US', currency: 'USD', holder: 'self', institution: 'I2', value: 40 * M, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C3', name: '米ドル預金（LLC）', assetClass: 'cash', country: 'US', currency: 'USD', holder: 'llc_us', institution: 'I2', value: 15 * M, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C4', name: '米ドル預金', assetClass: 'cash', country: 'CH', currency: 'USD', holder: 'office_jp', institution: 'I4', value: 30 * M, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C5', name: '円預金', assetClass: 'cash', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I3', value: 420 * OKU, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C6', name: '円預金（本人）', assetClass: 'cash', country: 'JP', currency: 'JPY', holder: 'self', institution: 'I3', value: 30 * OKU, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C7', name: '円の定期預金（2027年2月26日満期）', assetClass: 'cash', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I3', value: 100 * OKU, valuationDate: '2026-12-08', method: 'balance', liquidity: 'week', note: '満期前に解約すると手数料がかかる。' },
  { id: 'C8', name: 'ユーロ預金', assetClass: 'cash', country: 'CH', currency: 'EUR', holder: 'office_jp', institution: 'I4', value: 60 * M, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C9', name: 'ポンド預金', assetClass: 'cash', country: 'GB', currency: 'GBP', holder: 'self', institution: 'I5', value: 25 * M, valuationDate: '2026-11-30', method: 'balance', liquidity: 'today' },
  { id: 'C10', name: 'シンガポールドル預金', assetClass: 'cash', country: 'SG', currency: 'SGD', holder: 'office_sg', institution: 'I6', value: 80 * M, valuationDate: '2026-12-04', method: 'balance', liquidity: 'today' },
  { id: 'C11', name: '財団の預金', assetClass: 'cash', country: 'US', currency: 'USD', holder: 'foundation', institution: 'I2', value: 120 * M, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today', note: '寄付と助成のためにだけ使える。' },
  { id: 'C12', name: '娘の信託の預金', assetClass: 'cash', country: 'JP', currency: 'JPY', holder: 'trust', institution: 'I3', value: 60 * OKU, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },

  // ── 不動産 ───────────────────────────────
  { id: 'R1', name: 'サンフランシスコの自宅', assetClass: 'real_estate', country: 'US', currency: 'USD', holder: 'self', institution: 'I7', value: 48 * M, valuationDate: '2026-06-30', method: 'appraisal', liquidity: 'hold', note: '住まい。売却しない。' },
  { id: 'R2', name: '東京・港区の自宅', assetClass: 'real_estate', country: 'JP', currency: 'JPY', holder: 'self', institution: 'I7', value: 62 * OKU, valuationDate: '2026-03-31', method: 'appraisal', liquidity: 'hold', note: '住まい。売却しない。' },
  { id: 'R3', name: 'ロンドンのフラット', assetClass: 'real_estate', country: 'GB', currency: 'GBP', holder: 'self', institution: 'I7', value: 28 * M, valuationDate: '2026-06-30', method: 'appraisal', liquidity: 'year' },
  { id: 'R4', name: 'ニセコの別荘', assetClass: 'real_estate', country: 'JP', currency: 'JPY', holder: 'self', institution: 'I7', value: 24 * OKU, valuationDate: '2025-11-30', method: 'appraisal', liquidity: 'year' },
  { id: 'R5', name: '東京・渋谷区 研究所が入るオフィスビル', assetClass: 'real_estate', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I7', value: 380 * OKU, valuationDate: '2026-03-31', method: 'appraisal', liquidity: 'year', note: '創業した会社の研究所に貸している。' },
  { id: 'R6', name: 'シンガポール 商業施設の持ち分', assetClass: 'real_estate', country: 'SG', currency: 'SGD', holder: 'office_sg', institution: 'I7', value: 150 * M, valuationDate: '2026-09-30', method: 'appraisal', liquidity: 'year' },

  // ── ファンド（非上場） ──────────────────────
  { id: 'F1', name: '米国のベンチャーファンド（4本）', assetClass: 'fund', country: 'US', currency: 'USD', holder: 'llc_us', institution: 'I7', value: 420 * M, valuationDate: '2026-09-30', method: 'nav', liquidity: 'long', uncalled: 210 * M, note: 'まだ払い込んでいない約束が2億1,000万ドルある。' },
  { id: 'F2', name: 'パリの気候テックファンド', assetClass: 'fund', country: 'FR', currency: 'EUR', holder: 'office_jp', institution: 'I4', value: 80 * M, valuationDate: '2026-09-30', method: 'nav', liquidity: 'long', uncalled: 40 * M, note: 'まだ払い込んでいない約束が4,000万ユーロある。' },

  // ── 非上場会社（直接出資） ────────────────────
  { id: 'P1', name: '米国のAIスタートアップ（12社に直接出資）', assetClass: 'private_company', country: 'US', currency: 'USD', holder: 'llc_us', institution: 'I7', value: 650 * M, valuationDate: '2026-09-30', method: 'last_round', liquidity: 'long' },
  { id: 'P2', name: 'アジアのスタートアップ（8社）', assetClass: 'private_company', country: 'SG', currency: 'SGD', holder: 'office_sg', institution: 'I7', value: 120 * M, valuationDate: '2026-06-30', method: 'last_round', liquidity: 'long' },
  { id: 'P3', name: 'ドイツのロボット企業（直接出資）', assetClass: 'private_company', country: 'DE', currency: 'EUR', holder: 'office_jp', institution: 'I7', value: 40 * M, valuationDate: '2026-06-30', method: 'last_round', liquidity: 'long' },

  // ── 美術品・その他 ──────────────────────────
  { id: 'O1', name: '現代美術のコレクション', assetClass: 'other', country: 'US', currency: 'USD', holder: 'self', institution: 'I7', value: 160 * M, valuationDate: '2025-12-31', method: 'appraisal', liquidity: 'long' },
  { id: 'O2', name: '金（スイスで保管）', assetClass: 'other', country: 'CH', currency: 'USD', holder: 'office_jp', institution: 'I4', value: 90 * M, valuationDate: '2026-12-07', method: 'market', liquidity: 'week' },
];

export const LIABILITIES: Liability[] = [
  { id: 'L1', name: '株を担保にした借入', country: 'US', currency: 'USD', holder: 'self', institution: 'I1', balance: 1500 * M, rate: 0.054, maturity: '2028-06-30' },
  { id: 'L2', name: 'サンフランシスコの自宅のローン', country: 'US', currency: 'USD', holder: 'self', institution: 'I2', balance: 20 * M, rate: 0.061, maturity: '2034-03-31' },
  { id: 'L3', name: 'ロンドンのフラットのローン', country: 'GB', currency: 'GBP', holder: 'self', institution: 'I5', balance: 10 * M, rate: 0.058, maturity: '2030-09-30' },
];

export const SECURED_LOANS: SecuredLoan[] = [
  {
    id: 'L1',
    name: '株を担保にした借入',
    institution: 'I1',
    currency: 'USD',
    balance: 1500 * M,
    rate: 0.054,
    pledgedShares: 64 * M,
    targetLtv: 0.3,
    callLtv: 0.35,
    saleLtv: 0.45,
    advanceRate: { cash: 1, treasury: 0.95, equity: 0.7 },
    pledgeableHoldings: ['T1', 'E1'],
    call: {
      noticeAt: { tokyo: '2026-12-08T07:05', ny: '2026-12-07T17:05' },
      deadline: { tokyo: '2026-12-09T04:00', ny: '2026-12-08T14:00' },
    },
  },
];

export const CREDIT_LINES: CreditLine[] = [];

let n = 0;
const flow = (f: Omit<CashFlow, 'id'>): CashFlow => ({ id: `FL-${String(++n).padStart(3, '0')}`, ...f });

/** 本人が動かせる口座に入る・出る予定（承認待ちの案件は含まない） */
export const FLOWS: CashFlow[] = [
  // 米ドル
  flow({ date: '2026-12-15', currency: 'USD', amount: -0.15 * M, label: 'サンフランシスコの自宅のローン返済', category: 'loan', certainty: 'confirmed', holder: 'self' }),
  flow({ date: '2026-12-21', currency: 'USD', amount: -1.2 * M, label: '美術品の保管料と保険料（1年分）', category: 'maintenance', certainty: 'confirmed', holder: 'self' }),
  flow({ date: '2026-12-31', currency: 'USD', amount: 100 * M, label: '米国の短期国債の償還', category: 'maturity', certainty: 'confirmed', holder: 'self' }),
  flow({ date: '2026-12-31', currency: 'USD', amount: -6.75 * M, label: '株を担保にした借入の利息（12月分）', category: 'interest', certainty: 'confirmed', holder: 'self' }),
  flow({ date: '2027-01-15', currency: 'USD', amount: -45 * M, label: '米国の予定納税（第4四半期）', category: 'tax', certainty: 'confirmed', holder: 'self' }),
  flow({ date: '2027-01-15', currency: 'USD', amount: -0.15 * M, label: 'サンフランシスコの自宅のローン返済', category: 'loan', certainty: 'confirmed', holder: 'self' }),
  flow({ date: '2027-01-29', currency: 'USD', amount: -6.75 * M, label: '株を担保にした借入の利息（1月分）', category: 'interest', certainty: 'confirmed', holder: 'self' }),
  flow({ date: '2027-02-01', currency: 'USD', amount: -20 * M, label: '米国のベンチャーファンドの払込請求（投資のペースからの予想）', category: 'capital_call', certainty: 'expected', holder: 'llc_us' }),
  flow({ date: '2027-02-16', currency: 'USD', amount: -0.15 * M, label: 'サンフランシスコの自宅のローン返済', category: 'loan', certainty: 'confirmed', holder: 'self' }),
  flow({ date: '2027-02-26', currency: 'USD', amount: -6.75 * M, label: '株を担保にした借入の利息（2月分）', category: 'interest', certainty: 'confirmed', holder: 'self' }),

  // 円
  flow({ date: '2026-12-15', currency: 'JPY', amount: -0.5 * OKU, label: '資産管理会社の運営費', category: 'operating', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2026-12-25', currency: 'JPY', amount: 1.3 * OKU, label: '研究所のオフィスビルの賃料', category: 'rent', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2026-12-28', currency: 'JPY', amount: -1 * OKU, label: '固定資産税（第3期）', category: 'tax', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-01-15', currency: 'JPY', amount: -0.5 * OKU, label: '資産管理会社の運営費', category: 'operating', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-01-25', currency: 'JPY', amount: 1.3 * OKU, label: '研究所のオフィスビルの賃料', category: 'rent', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-02-15', currency: 'JPY', amount: -0.5 * OKU, label: '資産管理会社の運営費', category: 'operating', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-02-25', currency: 'JPY', amount: 1.3 * OKU, label: '研究所のオフィスビルの賃料', category: 'rent', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-03-01', currency: 'JPY', amount: -1 * OKU, label: '固定資産税（第4期）', category: 'tax', certainty: 'confirmed', holder: 'office_jp' }),

  // ユーロ
  flow({ date: '2026-12-31', currency: 'EUR', amount: -0.3 * M, label: 'スイスの銀行の管理手数料', category: 'operating', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-01-15', currency: 'EUR', amount: 1 * M, label: '欧州株式の配当', category: 'dividend', certainty: 'expected', holder: 'office_jp' }),
  flow({ date: '2027-02-10', currency: 'EUR', amount: -8 * M, label: '気候テックファンドの払込請求（予想）', category: 'capital_call', certainty: 'expected', holder: 'office_jp' }),

  // 英ポンド
  flow({ date: '2026-12-15', currency: 'GBP', amount: -0.12 * M, label: 'ロンドンのフラットの管理費とローン', category: 'maintenance', certainty: 'confirmed', holder: 'self' }),
  flow({ date: '2027-01-15', currency: 'GBP', amount: -0.12 * M, label: 'ロンドンのフラットの管理費とローン', category: 'maintenance', certainty: 'confirmed', holder: 'self' }),
  flow({ date: '2027-02-15', currency: 'GBP', amount: -0.12 * M, label: 'ロンドンのフラットの管理費とローン', category: 'maintenance', certainty: 'confirmed', holder: 'self' }),

  // シンガポールドル
  flow({ date: '2026-12-15', currency: 'SGD', amount: -0.3 * M, label: 'シンガポール法人の運営費', category: 'operating', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2026-12-31', currency: 'SGD', amount: 2.4 * M, label: '商業施設の賃料（四半期分）', category: 'rent', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2027-01-15', currency: 'SGD', amount: -0.3 * M, label: 'シンガポール法人の運営費', category: 'operating', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2027-01-20', currency: 'SGD', amount: -10 * M, label: 'アジアのスタートアップへの払込（予想）', category: 'investment', certainty: 'expected', holder: 'office_sg' }),
  flow({ date: '2027-02-15', currency: 'SGD', amount: -0.3 * M, label: 'シンガポール法人の運営費', category: 'operating', certainty: 'confirmed', holder: 'office_sg' }),
];

/** 90日より先の大きな支払い（資金繰りの画面で、備えとして示す） */
export const LONG_RANGE: { label: string; when: string; amount: number; currency: Currency; kind: 'fixed' | 'uncalled' }[] = [
  { label: 'ファンドの未払込みの約束（2本の合計）', when: '今後3〜4年に分けて', amount: 0, currency: 'JPY', kind: 'uncalled' },
  { label: '米国の確定申告（株の売却益の残り、税理士の見込み）', when: '2027年4月15日', amount: 120 * M, currency: 'USD', kind: 'fixed' },
  { label: '株を担保にした借入の返済期限', when: '2028年6月30日', amount: 1500 * M, currency: 'USD', kind: 'fixed' },
];

export const REQUESTS: ApprovalRequest[] = [
  {
    id: 'R-201',
    kind: 'payment',
    title: '株を担保にした借入の一部返済',
    purpose:
      '株価の下落で担保の比率が36.6%になり、銀行の基準35%を超えた。銀行の求めに応じ、比率を目標の30%に戻すため、借入の一部を返す。',
    amount: 272 * M,
    currency: 'USD',
    date: '2026-12-08',
    requestedAt: '2026-12-08',
    deadline: '2026-12-08',
    deadlineAt: { tokyo: '2026-12-09T04:00', ny: '2026-12-08T14:00' },
    requester: { name: '宮田', role: 'CFO' },
    reviewer: { name: '佐伯', role: '運用担当' },
    payee: { name: '借入の返済口座', bank: '米国のプライベートバンクA', country: 'US', account: '融資口座 末尾 1180', history: '2023年から毎月、利息を払っている口座' },
    holder: 'self',
    cureOf: 'L1',
    attachments: ['銀行からの通知（12月8日 7:05）', '担保の評価（12月7日の終値）'],
  },
  {
    id: 'R-202',
    kind: 'payment',
    title: '米国ベンチャーファンドIIIへの払込み',
    purpose: '2022年に約束した出資のうち、今回の払込請求の分。ファンドは12月15日までの入金を求めている。',
    amount: 25 * M,
    currency: 'USD',
    date: '2026-12-15',
    requestedAt: '2026-12-07',
    deadline: '2026-12-11',
    requester: { name: '佐伯', role: '運用担当' },
    reviewer: { name: '宮田', role: 'CFO' },
    payee: { name: 'ベンチャーファンドIII', bank: '米国の銀行', country: 'US', account: '末尾 2290', history: '2022年から5回、同じ口座に払い込んでいる' },
    holder: 'llc_us',
    assetClass: 'fund',
    country: 'US',
    fromCommitment: true,
    attachments: ['払込請求書（12月1日付）'],
  },
  {
    id: 'R-203',
    kind: 'payment',
    title: 'サンフランシスコの自宅の改修（中間金）',
    purpose: '耐震と屋根の改修（総額1,500万ドル）のうち2回目の支払い。工事は予定どおり進んでいる。',
    amount: 6 * M,
    currency: 'USD',
    date: '2026-12-18',
    requestedAt: '2026-12-07',
    deadline: '2026-12-16',
    requester: { name: 'ケイト', role: '米国の担当' },
    reviewer: { name: '宮田', role: 'CFO' },
    payee: {
      name: 'Bayview Builders Inc.',
      bank: '米国の銀行',
      country: 'US',
      account: '末尾 7731',
      history: '1回目（10月）は別の口座（末尾 4120）に支払った',
      changedOn: '2026-12-04',
      changedVia: 'メール',
    },
    holder: 'self',
    category: 'maintenance',
    budget: { label: '改修の予算', total: 15 * M, usedBefore: 5 * M },
    attachments: ['工事の出来高報告（11月末）', '口座変更の通知メール（12月4日）'],
  },
  {
    id: 'R-204',
    kind: 'investment',
    title: 'AIスタートアップへの追加出資（シリーズB）',
    purpose: '2025年に出資した医療画像AIの会社が資金を追加で集める。既存の株主として3,000万ドルを出す。',
    amount: 30 * M,
    currency: 'USD',
    date: '2026-12-21',
    requestedAt: '2026-12-04',
    deadline: '2026-12-15',
    requester: { name: '佐伯', role: '運用担当' },
    reviewer: { name: '宮田', role: 'CFO' },
    payee: { name: '出資先企業の資本金口座', bank: '米国の銀行', country: 'US', account: '末尾 5508', history: '2025年の出資で使った口座' },
    holder: 'llc_us',
    assetClass: 'private_company',
    country: 'US',
    attachments: ['投資の提案書', '出資契約書の案'],
  },
  {
    id: 'R-205',
    kind: 'payment',
    title: '年末の寄付（早瀬財団へ）',
    purpose: '年間の寄付計画に基づく、財団への年末の寄付。財団はこれを奨学金と研究助成にあてる。',
    amount: 30 * OKU,
    currency: 'JPY',
    date: '2026-12-25',
    requestedAt: '2026-12-01',
    deadline: '2026-12-22',
    requester: { name: '宮田', role: 'CFO' },
    reviewer: { name: '佐伯', role: '運用担当' },
    payee: { name: '早瀬財団', bank: '国内信託銀行C', country: 'JP', account: '財団の口座', history: '毎年の寄付で使っている口座' },
    holder: 'office_jp',
    category: 'donation',
    budget: { label: '年間の寄付の予算', total: 80 * OKU, usedBefore: 40 * OKU },
    attachments: ['寄付の決議（11月）'],
  },
];

export const POLICY: Policy = {
  escalationBody: '投資委員会',
  escalationSeal: '委',
  authorityAppliesTo: 'investment',
  sameDayFxPremiumBps: 3,
  sameDayFx: ['USD', 'JPY', 'EUR', 'GBP'],
  bands: {
    own_company: { min: 0, max: 0.6, note: '3年で50%以下へ下げる' },
    real_estate: { min: 0, max: 0.1 },
    listed_equity: { min: 0.1, max: 0.25 },
    bond: { min: 0.05, max: 0.2 },
    fund: { min: 0, max: 0.06 },
    private_company: { min: 0, max: 0.08 },
    cash: { min: 0.03, max: 0.1 },
    other: { min: 0, max: 0.03 },
  },
  privateCap: 0.12,
  buffers: { JPY: 30 * OKU, USD: 50 * M, EUR: 5 * M, GBP: 2 * M, SGD: 5 * M },
  authorityLimitJPY: 50 * OKU,
  payeeChangeDays: 30,
  saleHaircut: { listed_equity: 0.08, bond: 0.01 },
  bondSaleBps: 2,
};

export const DATASET: Dataset = {
  asOf: AS_OF,
  asOfTime: AS_OF_TIME,
  asOfNy: AS_OF_NY,
  fx: FX,
  holders: HOLDERS,
  institutions: INSTITUTIONS,
  holdings: HOLDINGS,
  liabilities: LIABILITIES,
  creditLines: CREDIT_LINES,
  flows: FLOWS,
  requests: REQUESTS,
  policy: POLICY,
  stock: STOCK,
  blackout: BLACKOUT,
  securedLoans: SECURED_LOANS,
  scene: SCENE,
};
