// デモ用の架空データ。アナン家（4世代・19人）の資産を、2026年12月8日 9:00 の時点で表す。
// 実在の金融機関・企業・人物とは関係ありません。金額は現地通貨。

import type {
  ApprovalRequest,
  CashFlow,
  CreditLine,
  Dataset,
  FxRates,
  Holder,
  Holding,
  Institution,
  Liability,
  Policy,
} from '../domain/types';

export const AS_OF = '2026-12-08';
export const AS_OF_TIME = '2026-12-08T09:00';

/** 想定の為替レート（1単位あたりの円） */
export const FX: FxRates = { JPY: 1, USD: 152.4, EUR: 163.2, GBP: 194.6, SGD: 114.1 };

/** 次の家族会議 */
export const NEXT_FAMILY_COUNCIL = '2026-12-19';

export const FAMILY = {
  name: 'アナン家',
  office: 'アナン家資産管理株式会社',
  representative: 'アナン',
  members: 19,
  generations: 4,
};

const OKU = 1e8; // 円の「億」
const M = 1e6; // 外貨の「百万」

export const HOLDERS: Holder[] = [
  {
    id: 'office_jp',
    name: 'アナン家資産管理株式会社',
    short: '資産管理会社',
    kind: 'company',
    usableByOffice: true,
    note: '家族の資産を預かり、運用と支払いを行う。代表はアナン。',
  },
  {
    id: 'office_sg',
    name: 'Anan Family Investments Pte. Ltd.',
    short: 'シンガポール法人',
    kind: 'company',
    usableByOffice: true,
    note: '米国とアジアへの投資を担う子会社。',
  },
  {
    id: 'gen1',
    name: '第1世代（祖母・94歳）',
    short: '第1世代（祖母）',
    kind: 'person',
    generation: 1,
    usableByOffice: false,
    note: '創業者の妻。東京の本家に住む。',
  },
  {
    id: 'gen2',
    name: '第2世代（父・母・叔母・叔父）',
    short: '第2世代',
    kind: 'person',
    generation: 2,
    usableByOffice: false,
    note: '父は家業の事業会社の会長。',
  },
  {
    id: 'gen3',
    name: '第3世代（アナン・妻・妹夫妻・いとこ2人）',
    short: '第3世代',
    kind: 'person',
    generation: 3,
    usableByOffice: false,
    note: '個人名義の口座は本人のもの。代表は動かせない。',
  },
  {
    id: 'gen4',
    name: '第4世代のための信託（子・甥姪8人）',
    short: '第4世代（信託）',
    kind: 'trust',
    generation: 4,
    usableByOffice: false,
    note: '教育と生活のためにだけ使える。',
  },
];

export const INSTITUTIONS: Institution[] = [
  { id: 'I1', name: '国内信託銀行A', type: '信託銀行', city: '東京', country: 'JP', feed: 'api', cadence: '毎日 7:00', lastUpdated: '2026-12-08T07:00' },
  { id: 'I2', name: '国内証券B', type: '証券会社', city: '東京', country: 'JP', feed: 'api', cadence: '毎日 7:00', lastUpdated: '2026-12-08T07:00' },
  { id: 'I3', name: 'スイスの銀行C', type: 'プライベートバンク', city: 'チューリッヒ', country: 'CH', feed: 'swift', cadence: '毎日', lastUpdated: '2026-12-08T06:10' },
  { id: 'I4', name: '米国の銀行D', type: 'カストディ銀行', city: 'ニューヨーク', country: 'US', feed: 'api', cadence: '毎日（米国の取引終了後）', lastUpdated: '2026-12-08T07:30' },
  { id: 'I5', name: 'シンガポール銀行E', type: '商業銀行', city: 'シンガポール', country: 'SG', feed: 'csv', cadence: '毎週金曜', lastUpdated: '2026-12-04T18:00' },
  { id: 'I6', name: '英国の銀行F', type: 'プライベートバンク', city: 'ロンドン', country: 'GB', feed: 'pdf', cadence: '毎月末', lastUpdated: '2026-11-30T23:00' },
  { id: 'I7', name: '直接保有', type: '登記簿・株主名簿・鑑定書', city: '各国', country: 'JP', feed: 'manual', cadence: '鑑定・決算のたび', lastUpdated: '2026-11-20T10:00' },
];

export const HOLDINGS: Holding[] = [
  // ── 現金・預金 ─────────────────────────────
  { id: 'C1', name: '普通預金', assetClass: 'cash', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I1', value: 142 * OKU, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C2', name: '定期預金（2027年1月29日満期）', assetClass: 'cash', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I1', value: 80 * OKU, valuationDate: '2026-12-08', method: 'balance', liquidity: 'week', note: '満期前に解約すると手数料がかかる。' },
  { id: 'C3', name: '証券口座の預り金', assetClass: 'cash', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I2', value: 18 * OKU, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C4', name: '信託の預金', assetClass: 'cash', country: 'JP', currency: 'JPY', holder: 'gen4', institution: 'I1', value: 42 * OKU, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today', note: '教育と生活のためにだけ使える。' },
  { id: 'C5', name: '普通預金', assetClass: 'cash', country: 'JP', currency: 'JPY', holder: 'gen1', institution: 'I1', value: 36 * OKU, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C6', name: '普通預金', assetClass: 'cash', country: 'JP', currency: 'JPY', holder: 'gen2', institution: 'I1', value: 28 * OKU, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C7', name: '米ドル当座預金', assetClass: 'cash', country: 'US', currency: 'USD', holder: 'office_sg', institution: 'I4', value: 96 * M, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C8', name: '米ドル預金', assetClass: 'cash', country: 'CH', currency: 'USD', holder: 'office_jp', institution: 'I3', value: 38 * M, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C9', name: '米ドル預金', assetClass: 'cash', country: 'US', currency: 'USD', holder: 'gen3', institution: 'I4', value: 12 * M, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C10', name: 'ユーロ預金', assetClass: 'cash', country: 'CH', currency: 'EUR', holder: 'office_jp', institution: 'I3', value: 26 * M, valuationDate: '2026-12-08', method: 'balance', liquidity: 'today' },
  { id: 'C11', name: 'ポンド預金', assetClass: 'cash', country: 'GB', currency: 'GBP', holder: 'office_jp', institution: 'I6', value: 9 * M, valuationDate: '2026-11-30', method: 'balance', liquidity: 'today', pledged: 4 * M, note: '400万ポンドはロンドン邸宅ローンの担保。' },
  { id: 'C12', name: 'ポンド預金', assetClass: 'cash', country: 'GB', currency: 'GBP', holder: 'gen4', institution: 'I6', value: 1.2 * M, valuationDate: '2026-11-30', method: 'balance', liquidity: 'today', note: 'ロンドンで学ぶ家族の生活費。' },
  { id: 'C13', name: 'シンガポールドル預金', assetClass: 'cash', country: 'SG', currency: 'SGD', holder: 'office_sg', institution: 'I5', value: 38 * M, valuationDate: '2026-12-04', method: 'balance', liquidity: 'today' },
  { id: 'C14', name: 'シンガポールドル預金', assetClass: 'cash', country: 'SG', currency: 'SGD', holder: 'gen3', institution: 'I5', value: 6 * M, valuationDate: '2026-12-04', method: 'balance', liquidity: 'today' },

  // ── 家業の事業会社株式 ──────────────────────
  { id: 'B1', name: '家業の事業会社 株式（資産管理会社の持ち分）', assetClass: 'family_business', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I2', value: 2500 * OKU, valuationDate: '2026-12-07', method: 'market', liquidity: 'hold', note: '東証プライム上場。家族で発行済株式の31%を持つ。議決権を保つため売却しない。' },
  { id: 'B2', name: '家業の事業会社 株式（第2世代の持ち分）', assetClass: 'family_business', country: 'JP', currency: 'JPY', holder: 'gen2', institution: 'I2', value: 1500 * OKU, valuationDate: '2026-12-07', method: 'market', liquidity: 'hold' },
  { id: 'B3', name: '家業の事業会社 株式（祖母の持ち分）', assetClass: 'family_business', country: 'JP', currency: 'JPY', holder: 'gen1', institution: 'I2', value: 970 * OKU, valuationDate: '2026-12-07', method: 'market', liquidity: 'hold' },

  // ── 不動産 ───────────────────────────────
  { id: 'R1', name: '東京・千代田区 オフィスビル（1棟）', assetClass: 'real_estate', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I7', value: 980 * OKU, valuationDate: '2026-03-31', method: 'appraisal', liquidity: 'year' },
  { id: 'R2', name: '東京・港区 賃貸住宅（3棟）', assetClass: 'real_estate', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I7', value: 520 * OKU, valuationDate: '2026-03-31', method: 'appraisal', liquidity: 'year' },
  { id: 'R3', name: '東京・渋谷区 本家の住まい', assetClass: 'real_estate', country: 'JP', currency: 'JPY', holder: 'gen1', institution: 'I7', value: 95 * OKU, valuationDate: '2026-03-31', method: 'appraisal', liquidity: 'hold', note: '家族の住まい。売却しない。' },
  { id: 'R4', name: 'ニューヨーク・マンハッタン 賃貸集合住宅（120戸）', assetClass: 'real_estate', country: 'US', currency: 'USD', holder: 'office_sg', institution: 'I7', value: 310 * M, valuationDate: '2025-12-31', method: 'appraisal', liquidity: 'year', note: '米国の子会社を通じて持つ。' },
  { id: 'R5', name: 'ロンドン・ケンジントン 邸宅', assetClass: 'real_estate', country: 'GB', currency: 'GBP', holder: 'office_jp', institution: 'I7', value: 68 * M, valuationDate: '2026-06-30', method: 'appraisal', liquidity: 'hold', note: 'ロンドンで学ぶ家族の住まい。英国の子会社を通じて持つ。' },
  { id: 'R6', name: 'パリ8区 商業ビル', assetClass: 'real_estate', country: 'FR', currency: 'EUR', holder: 'office_jp', institution: 'I7', value: 230 * M, valuationDate: '2026-06-30', method: 'appraisal', liquidity: 'year' },
  { id: 'R7', name: 'シンガポール 住宅2戸と物流倉庫の持ち分', assetClass: 'real_estate', country: 'SG', currency: 'SGD', holder: 'office_sg', institution: 'I7', value: 290 * M, valuationDate: '2026-09-30', method: 'appraisal', liquidity: 'year' },

  // ── 上場株式 ─────────────────────────────
  { id: 'E1', name: '米国株式（大型株中心）', assetClass: 'listed_equity', country: 'US', currency: 'USD', holder: 'office_sg', institution: 'I4', value: 520 * M, valuationDate: '2026-12-07', method: 'market', liquidity: 'week' },
  { id: 'E2', name: '欧州株式', assetClass: 'listed_equity', country: 'EU', currency: 'EUR', holder: 'office_jp', institution: 'I3', value: 180 * M, valuationDate: '2026-12-07', method: 'market', liquidity: 'week' },
  { id: 'E3', name: '日本株式（家業を除く）', assetClass: 'listed_equity', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I2', value: 310 * OKU, valuationDate: '2026-12-07', method: 'market', liquidity: 'week' },
  { id: 'E4', name: '英国株式', assetClass: 'listed_equity', country: 'GB', currency: 'GBP', holder: 'gen3', institution: 'I6', value: 45 * M, valuationDate: '2026-11-30', method: 'market', liquidity: 'week' },
  { id: 'E5', name: 'シンガポール株式・REIT', assetClass: 'listed_equity', country: 'SG', currency: 'SGD', holder: 'office_sg', institution: 'I5', value: 70 * M, valuationDate: '2026-12-04', method: 'market', liquidity: 'week' },

  // ── 債券 ────────────────────────────────
  { id: 'D1', name: '米国債（1年以内の短期債を含む）', assetClass: 'bond', country: 'US', currency: 'USD', holder: 'office_sg', institution: 'I4', value: 260 * M, valuationDate: '2026-12-07', method: 'market', liquidity: 'week', note: 'うち4,000万ドルは12月31日に償還。' },
  { id: 'D2', name: '日本国債', assetClass: 'bond', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I1', value: 280 * OKU, valuationDate: '2026-12-07', method: 'market', liquidity: 'week' },
  { id: 'D3', name: 'ドイツ国債', assetClass: 'bond', country: 'DE', currency: 'EUR', holder: 'office_jp', institution: 'I3', value: 120 * M, valuationDate: '2026-12-07', method: 'market', liquidity: 'week' },
  { id: 'D4', name: '英国債', assetClass: 'bond', country: 'GB', currency: 'GBP', holder: 'office_jp', institution: 'I6', value: 35 * M, valuationDate: '2026-11-30', method: 'market', liquidity: 'week' },
  { id: 'D5', name: 'シンガポール国債', assetClass: 'bond', country: 'SG', currency: 'SGD', holder: 'office_sg', institution: 'I5', value: 70 * M, valuationDate: '2026-12-04', method: 'market', liquidity: 'week' },

  // ── ファンド（非上場） ──────────────────────
  { id: 'F1', name: '米国のバイアウト・グロース・ベンチャーファンド（3本）', assetClass: 'fund', country: 'US', currency: 'USD', holder: 'office_sg', institution: 'I4', value: 340 * M, valuationDate: '2026-09-30', method: 'nav', liquidity: 'long', uncalled: 170 * M, note: 'まだ払い込んでいない約束が1億7,000万ドルある。' },
  { id: 'F2', name: '欧州インフラファンド', assetClass: 'fund', country: 'EU', currency: 'EUR', holder: 'office_jp', institution: 'I3', value: 90 * M, valuationDate: '2026-09-30', method: 'nav', liquidity: 'long', uncalled: 40 * M },
  { id: 'F3', name: 'アジア成長企業ファンド', assetClass: 'fund', country: 'SG', currency: 'SGD', holder: 'office_sg', institution: 'I5', value: 100 * M, valuationDate: '2026-06-30', method: 'nav', liquidity: 'long', uncalled: 55 * M },

  // ── 非上場会社（直接投資） ───────────────────
  { id: 'P1', name: '国内の非上場企業（物流・素材の4社）', assetClass: 'private_company', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I7', value: 130 * OKU, valuationDate: '2026-09-30', method: 'last_round', liquidity: 'long' },
  { id: 'P2', name: '米国の非上場テック企業（2社）', assetClass: 'private_company', country: 'US', currency: 'USD', holder: 'office_sg', institution: 'I7', value: 120 * M, valuationDate: '2026-07-15', method: 'last_round', liquidity: 'long' },
  { id: 'P3', name: 'シンガポールの不動産管理会社（100%子会社）', assetClass: 'private_company', country: 'SG', currency: 'SGD', holder: 'office_sg', institution: 'I7', value: 95 * M, valuationDate: '2026-03-31', method: 'book', liquidity: 'long' },

  // ── 美術品・その他 ──────────────────────────
  { id: 'O1', name: '美術品コレクション（ジュネーブで保管）', assetClass: 'other', country: 'CH', currency: 'USD', holder: 'office_jp', institution: 'I7', value: 90 * M, valuationDate: '2025-11-30', method: 'appraisal', liquidity: 'long' },
];

export const LIABILITIES: Liability[] = [
  { id: 'L1', name: '東京オフィスビルの借入', country: 'JP', currency: 'JPY', holder: 'office_jp', institution: 'I1', balance: 220 * OKU, rate: 0.012, maturity: '2031-03-31' },
  { id: 'L2', name: 'ニューヨーク集合住宅のローン', country: 'US', currency: 'USD', holder: 'office_sg', institution: 'I4', balance: 120 * M, rate: 0.062, maturity: '2029-06-30' },
  { id: 'L3', name: 'ロンドン邸宅のローン', country: 'GB', currency: 'GBP', holder: 'office_jp', institution: 'I6', balance: 30 * M, rate: 0.06, maturity: '2029-09-30' },
];

export const CREDIT_LINES: CreditLine[] = [
  { id: 'CL1', name: '有価証券を担保にした融資枠', institution: 'I3', limit: 150 * M, currency: 'USD', drawn: 0, rate: 0.046 },
];

let n = 0;
const flow = (f: Omit<CashFlow, 'id'>): CashFlow => ({ id: `FL-${String(++n).padStart(3, '0')}`, ...f });

/** 資産管理会社と投資会社の口座に入る・出る予定（承認待ちの案件は含まない） */
export const FLOWS: CashFlow[] = [
  // 円
  flow({ date: '2026-12-10', currency: 'JPY', amount: 25 * OKU, label: '家業の事業会社の中間配当', category: 'dividend', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2026-12-15', currency: 'JPY', amount: -3.2 * OKU, label: '資産管理会社の運営費と賞与', category: 'operating', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2026-12-25', currency: 'JPY', amount: -5 * OKU, label: '家族財団への年末の寄付', category: 'donation', certainty: 'scheduled', holder: 'office_jp' }),
  flow({ date: '2026-12-28', currency: 'JPY', amount: -3.8 * OKU, label: '固定資産税（第3期）', category: 'tax', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2026-12-28', currency: 'JPY', amount: 4.6 * OKU, label: '東京の賃料収入', category: 'rent', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2026-12-28', currency: 'JPY', amount: -1.8 * OKU, label: 'オフィスビル借入の返済', category: 'loan', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-01-15', currency: 'JPY', amount: -1.2 * OKU, label: '資産管理会社の運営費', category: 'operating', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-01-27', currency: 'JPY', amount: 4.6 * OKU, label: '東京の賃料収入', category: 'rent', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-01-28', currency: 'JPY', amount: -1.8 * OKU, label: 'オフィスビル借入の返済', category: 'loan', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-02-15', currency: 'JPY', amount: -1.2 * OKU, label: '資産管理会社の運営費', category: 'operating', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-02-26', currency: 'JPY', amount: 4.6 * OKU, label: '東京の賃料収入', category: 'rent', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-02-26', currency: 'JPY', amount: -1.8 * OKU, label: 'オフィスビル借入の返済', category: 'loan', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-03-01', currency: 'JPY', amount: -3.8 * OKU, label: '固定資産税（第4期）', category: 'tax', certainty: 'confirmed', holder: 'office_jp' }),

  // 米ドル
  flow({ date: '2026-12-15', currency: 'USD', amount: 1.2 * M, label: 'ニューヨーク集合住宅の賃料（経費を引いた額）', category: 'rent', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2026-12-21', currency: 'USD', amount: -0.62 * M, label: 'ニューヨーク集合住宅ローンの利息', category: 'loan', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2026-12-31', currency: 'USD', amount: 40 * M, label: '米国短期国債の償還', category: 'maturity', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2027-01-15', currency: 'USD', amount: 1.2 * M, label: 'ニューヨーク集合住宅の賃料（経費を引いた額）', category: 'rent', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2027-01-15', currency: 'USD', amount: -6.5 * M, label: '米国の予定納税（四半期分）', category: 'tax', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2027-01-20', currency: 'USD', amount: -0.62 * M, label: 'ニューヨーク集合住宅ローンの利息', category: 'loan', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2027-01-22', currency: 'USD', amount: 8 * M, label: '米国ファンドからの分配', category: 'distribution', certainty: 'expected', holder: 'office_sg' }),
  flow({ date: '2027-01-29', currency: 'USD', amount: -0.9 * M, label: '美術品の保管料と保険料（1年分）', category: 'maintenance', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-02-10', currency: 'USD', amount: -12 * M, label: '米国ファンドの払込請求（投資のペースからの予想）', category: 'capital_call', certainty: 'expected', holder: 'office_sg' }),
  flow({ date: '2027-02-16', currency: 'USD', amount: 1.2 * M, label: 'ニューヨーク集合住宅の賃料（経費を引いた額）', category: 'rent', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2027-02-22', currency: 'USD', amount: -0.62 * M, label: 'ニューヨーク集合住宅ローンの利息', category: 'loan', certainty: 'confirmed', holder: 'office_sg' }),

  // ユーロ
  flow({ date: '2026-12-31', currency: 'EUR', amount: -6 * M, label: '欧州インフラファンドの払込請求（予想）', category: 'capital_call', certainty: 'expected', holder: 'office_jp' }),
  flow({ date: '2027-01-04', currency: 'EUR', amount: 2.3 * M, label: 'パリ商業ビルの賃料（1〜3月分）', category: 'rent', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-01-05', currency: 'EUR', amount: 1.4 * M, label: 'ドイツ国債の利払い', category: 'interest', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-02-15', currency: 'EUR', amount: -1.2 * M, label: 'パリ商業ビルの修繕', category: 'maintenance', certainty: 'scheduled', holder: 'office_jp' }),
  flow({ date: '2027-02-26', currency: 'EUR', amount: 0.6 * M, label: '欧州株式の配当', category: 'dividend', certainty: 'expected', holder: 'office_jp' }),

  // 英ポンド
  flow({ date: '2026-12-15', currency: 'GBP', amount: -0.18 * M, label: 'ロンドン邸宅の管理費と人件費', category: 'maintenance', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2026-12-31', currency: 'GBP', amount: -0.45 * M, label: 'ロンドン邸宅ローンの利息（四半期分）', category: 'loan', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-01-08', currency: 'GBP', amount: -0.35 * M, label: '英国の学費（第4世代3人・春学期）', category: 'education', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-01-15', currency: 'GBP', amount: -0.18 * M, label: 'ロンドン邸宅の管理費と人件費', category: 'maintenance', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-01-29', currency: 'GBP', amount: -1.6 * M, label: '英国子会社の法人税', category: 'tax', certainty: 'confirmed', holder: 'office_jp' }),
  flow({ date: '2027-02-15', currency: 'GBP', amount: -0.18 * M, label: 'ロンドン邸宅の管理費と人件費', category: 'maintenance', certainty: 'confirmed', holder: 'office_jp' }),

  // シンガポールドル
  flow({ date: '2026-12-15', currency: 'SGD', amount: -0.4 * M, label: 'シンガポール事務所の運営費', category: 'operating', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2026-12-28', currency: 'SGD', amount: 2 * M, label: '不動産管理子会社からの配当', category: 'dividend', certainty: 'scheduled', holder: 'office_sg' }),
  flow({ date: '2026-12-31', currency: 'SGD', amount: 0.35 * M, label: '住宅と倉庫の賃料', category: 'rent', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2027-01-15', currency: 'SGD', amount: -0.4 * M, label: 'シンガポール事務所の運営費', category: 'operating', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2027-01-29', currency: 'SGD', amount: 0.35 * M, label: '住宅と倉庫の賃料', category: 'rent', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2027-02-05', currency: 'SGD', amount: -5 * M, label: 'アジア成長企業ファンドの払込請求（予想）', category: 'capital_call', certainty: 'expected', holder: 'office_sg' }),
  flow({ date: '2027-02-15', currency: 'SGD', amount: -0.4 * M, label: 'シンガポール事務所の運営費', category: 'operating', certainty: 'confirmed', holder: 'office_sg' }),
  flow({ date: '2027-02-26', currency: 'SGD', amount: 0.35 * M, label: '住宅と倉庫の賃料', category: 'rent', certainty: 'confirmed', holder: 'office_sg' }),
];

/** 90日より先の大きな支払い（資金繰りの画面で、備えとして示す） */
export const LONG_RANGE = [
  { label: 'ファンドの未払込みの約束（3本の合計）', when: '今後3〜4年に分けて', amountJPY: 0, kind: 'uncalled' as const },
  { label: '祖母の相続が起きた場合の相続税（顧問税理士の試算、10月）', when: '相続から10か月以内', amountJPY: 520 * OKU, kind: 'fixed' as const },
  { label: '東京オフィスビル借入の返済', when: '2031年3月', amountJPY: 220 * OKU, kind: 'fixed' as const },
];

export const REQUESTS: ApprovalRequest[] = [
  {
    id: 'R-101',
    kind: 'payment',
    title: '米国バイアウトファンドIVへの払込み',
    purpose: '2023年に約束した出資1億ドルのうち、今回の払込請求の分。ファンドは12月18日までの入金を求めている。',
    amount: 18 * M,
    currency: 'USD',
    date: '2026-12-18',
    requestedAt: '2026-12-07',
    deadline: '2026-12-16',
    requester: { name: '佐藤', role: '運用担当' },
    reviewer: { name: '林', role: '財務責任者' },
    payee: { name: '米国バイアウトファンドIV', bank: '米国の銀行D', country: 'US', account: '末尾 4417', history: '2023年から6回、同じ口座に払い込んでいる' },
    holder: 'office_sg',
    assetClass: 'fund',
    country: 'US',
    fromCommitment: true,
    attachments: ['払込請求書（12月4日付）', 'ファンドの四半期報告（9月末）'],
  },
  {
    id: 'R-102',
    kind: 'payment',
    title: 'ロンドン邸宅の改修工事（中間金）',
    purpose: '屋根と配管の改修（総額650万ポンド）のうち2回目の支払い。工事は予定どおり進んでいる。',
    amount: 2.4 * M,
    currency: 'GBP',
    date: '2026-12-21',
    requestedAt: '2026-12-07',
    deadline: '2026-12-17',
    requester: { name: '田中', role: '不動産担当' },
    reviewer: { name: '林', role: '財務責任者' },
    payee: { name: 'Kensington Builders Ltd.', bank: '英国の銀行', country: 'GB', account: '末尾 0921', history: '1回目（9月）は別の口座（末尾 5530）に支払った', changedOn: '2026-12-05', changedVia: 'メール' },
    holder: 'office_jp',
    budget: { label: '改修の予算', total: 6.5 * M, usedBefore: 1.6 * M },
    attachments: ['工事の出来高報告（11月末）', '口座変更の通知メール（12月5日）'],
  },
  {
    id: 'R-103',
    kind: 'investment',
    title: 'シンガポールの物流倉庫の取得',
    purpose: 'ジュロン地区の物流倉庫（築4年、稼働率97%）を取得する。想定利回りは年5.1%。売主は1月15日の決済を求めている。',
    amount: 120 * M,
    currency: 'SGD',
    date: '2027-01-15',
    requestedAt: '2026-12-04',
    deadline: '2026-12-25',
    requester: { name: 'リム', role: 'シンガポールの投資担当' },
    reviewer: { name: '林', role: '財務責任者' },
    payee: { name: '売主の弁護士の預り口座', bank: 'シンガポール銀行E', country: 'SG', account: '末尾 7782', history: '初めての支払先。12月4日に弁護士事務所へ電話で確認済み', firstTime: true, callbackDone: true },
    holder: 'office_sg',
    assetClass: 'real_estate',
    country: 'SG',
    attachments: ['鑑定書（11月）', '投資委員会の議事録（12月3日）', '売買契約書の案'],
  },
  {
    id: 'R-104',
    kind: 'investment',
    title: '日本株式の買い増し',
    purpose: '家業以外の日本株式を30億円買い増し、家業の株式への偏りを少しずつ薄める（投資委員会の年間計画どおり）。',
    amount: 30 * OKU,
    currency: 'JPY',
    date: '2026-12-10',
    requestedAt: '2026-12-07',
    deadline: '2026-12-09',
    requester: { name: '佐藤', role: '運用担当' },
    reviewer: { name: '林', role: '財務責任者' },
    payee: { name: '自社の証券口座', bank: '国内証券B', country: 'JP', account: '自社名義', history: '自社の口座の間の移動' },
    holder: 'office_jp',
    assetClass: 'listed_equity',
    country: 'JP',
    attachments: ['投資委員会の年間計画（2026年度）'],
  },
  {
    id: 'R-105',
    kind: 'investment',
    title: '米国ソフトウェア企業への直接出資',
    purpose: '企業向けソフトウェアの米国企業（シリーズC）に2,500万ドルを出資する。既存の株主として優先して参加できる枠。',
    amount: 25 * M,
    currency: 'USD',
    date: '2026-12-22',
    requestedAt: '2026-12-06',
    deadline: '2026-12-15',
    requester: { name: '佐藤', role: '運用担当' },
    reviewer: { name: '林', role: '財務責任者' },
    payee: { name: '出資先企業の資本金口座', bank: '米国の銀行', country: 'US', account: '末尾 3306', history: '2025年の出資で使った口座' },
    holder: 'office_sg',
    assetClass: 'private_company',
    country: 'US',
    attachments: ['投資の提案書', '出資契約書の案'],
  },
  {
    id: 'R-106',
    kind: 'payment',
    title: '年末の家族への分配',
    purpose: '家族の取り決めに基づく年末の分配。4世代19人の登録口座へ支払う。',
    amount: 12 * OKU,
    currency: 'JPY',
    date: '2026-12-24',
    requestedAt: '2026-12-01',
    deadline: '2026-12-22',
    requester: { name: '林', role: '財務責任者' },
    reviewer: { name: '佐藤', role: '運用担当' },
    payee: { name: '家族19人の登録口座', bank: '国内信託銀行A ほか', country: 'JP', account: '19人分', history: '毎年の分配で使っている口座' },
    holder: 'office_jp',
    budget: { label: '年間の分配の予算', total: 30 * OKU, usedBefore: 14 * OKU },
    attachments: ['分配の一覧（19人分）'],
  },
];

export const POLICY: Policy = {
  bands: {
    family_business: { min: 0, max: 0.4, note: '長期の目標は35%' },
    real_estate: { min: 0.2, max: 0.3 },
    listed_equity: { min: 0.1, max: 0.2 },
    bond: { min: 0.05, max: 0.15 },
    fund: { min: 0.03, max: 0.08 },
    private_company: { min: 0, max: 0.05 },
    cash: { min: 0.03, max: 0.08 },
    other: { min: 0, max: 0.03 },
  },
  privateCap: 0.14,
  buffers: { JPY: 50 * OKU, USD: 25 * M, EUR: 5 * M, GBP: 2 * M, SGD: 5 * M },
  authorityLimitJPY: 50 * OKU,
  payeeChangeDays: 30,
  saleHaircut: { listed_equity: 0.08, bond: 0.01 },
  bondSaleBps: 2,
};

export const DATASET: Dataset = {
  asOf: AS_OF,
  asOfTime: AS_OF_TIME,
  fx: FX,
  holders: HOLDERS,
  institutions: INSTITUTIONS,
  holdings: HOLDINGS,
  liabilities: LIABILITIES,
  creditLines: CREDIT_LINES,
  flows: FLOWS,
  requests: REQUESTS,
  policy: POLICY,
};
