// TRUSTBASE のデータの形。金額はすべて「その資産の通貨（現地通貨）」の額で持ち、
// 表示のときに為替レートで換算する。日付は 'YYYY-MM-DD'。

export type Currency = 'JPY' | 'USD' | 'EUR' | 'GBP' | 'SGD';
export const CURRENCIES: readonly Currency[] = ['JPY', 'USD', 'EUR', 'GBP', 'SGD'];

export type CountryCode = 'JP' | 'US' | 'GB' | 'SG' | 'FR' | 'DE' | 'EU' | 'CH';

export type AssetClass =
  | 'own_company'
  | 'real_estate'
  | 'listed_equity'
  | 'bond'
  | 'fund'
  | 'private_company'
  | 'cash'
  | 'other';

/** 現金にするまでの目安。'hold' は売却しない前提（自社株・住まいなど）。 */
export type LiquidityTier = 'today' | 'week' | 'year' | 'long' | 'hold';

export type ValuationMethod = 'balance' | 'market' | 'nav' | 'appraisal' | 'last_round' | 'book';

export type HolderId = 'self' | 'office_jp' | 'llc_us' | 'office_sg' | 'foundation' | 'trust';

export interface Holder {
  id: HolderId;
  name: string;
  short: string;
  kind: 'company' | 'person' | 'trust' | 'foundation';
  /** 本人が自分の判断で動かせるか（財団・信託は動かせない） */
  usableByOffice: boolean;
  note: string;
}

export type FeedKind = 'api' | 'swift' | 'csv' | 'pdf' | 'manual';

export interface Institution {
  id: string;
  name: string;
  /** 信託銀行・プライベートバンクなど */
  type: string;
  city: string;
  country: CountryCode;
  feed: FeedKind;
  cadence: string;
  /** 最後にデータを取り込んだ日時（日本時間、'YYYY-MM-DDTHH:mm'） */
  lastUpdated: string;
}

export interface Holding {
  id: string;
  name: string;
  assetClass: AssetClass;
  country: CountryCode;
  currency: Currency;
  holder: HolderId;
  institution: string;
  /** 現地通貨での評価額 */
  value: number;
  valuationDate: string;
  method: ValuationMethod;
  liquidity: LiquidityTier;
  /** 担保に入っている額（現地通貨） */
  pledged?: number;
  /** ファンドの未払込みの約束額（現地通貨） */
  uncalled?: number;
  note?: string;
}

export interface Liability {
  id: string;
  name: string;
  country: CountryCode;
  currency: Currency;
  holder: HolderId;
  institution: string;
  balance: number;
  rate: number;
  maturity: string;
}

export interface CreditLine {
  id: string;
  name: string;
  institution: string;
  /** 枠の大きさ（currency 建て） */
  limit: number;
  currency: Currency;
  drawn: number;
  /** 年利 */
  rate: number;
}

export type Certainty = 'confirmed' | 'scheduled' | 'expected';

export type FlowCategory =
  | 'dividend'
  | 'rent'
  | 'interest'
  | 'maturity'
  | 'distribution'
  | 'tax'
  | 'capital_call'
  | 'loan'
  | 'operating'
  | 'education'
  | 'family'
  | 'donation'
  | 'maintenance'
  | 'investment'
  | 'fx';

export interface CashFlow {
  id: string;
  date: string;
  currency: Currency;
  /** 入金は正、出金は負（現地通貨） */
  amount: number;
  label: string;
  category: FlowCategory;
  certainty: Certainty;
  holder: HolderId;
  /** 承認の案件から生じた出金なら、その案件の番号 */
  requestId?: string;
  /** 想定（ストレス）や試算で足したもの */
  hypothetical?: boolean;
}

export interface Person {
  name: string;
  role: string;
}

export interface Payee {
  name: string;
  bank: string;
  country: CountryCode;
  /** 口座番号の末尾など、伏せた表記 */
  account: string;
  /** この口座への支払い実績 */
  history: string;
  /** 口座が変わった日（変わっていなければ undefined） */
  changedOn?: string;
  changedVia?: string;
  /** 初めての支払先か */
  firstTime?: boolean;
  /** 登録済みの電話番号などへの折り返しで、口座を確かめたか */
  callbackDone?: boolean;
}

export interface ApprovalRequest {
  id: string;
  kind: 'investment' | 'payment';
  title: string;
  purpose: string;
  amount: number;
  currency: Currency;
  /** 実行（支払い）日 */
  date: string;
  requestedAt: string;
  deadline: string;
  requester: Person;
  reviewer: Person;
  payee: Payee;
  holder: HolderId;
  /** 投資の場合、増える資産の種類と国 */
  assetClass?: AssetClass;
  country?: CountryCode;
  /** 既存の約束（未払込み）からの払込みか。そうなら非公開資産の合計は増えない */
  fromCommitment?: boolean;
  /** 予算のある支払い（改修費・寄付など） */
  budget?: { label: string; total: number; usedBefore: number };
  /** 株を担保にした借入の、担保の比率を戻すための返済（借入のid） */
  cureOf?: string;
  /** 資金繰りでの分類（省くと、種類から決める） */
  category?: FlowCategory;
  /** 時刻まで決まっている期限（銀行の締め切りなど） */
  deadlineAt?: DualTime;
  /** 起案時に添えられた資料 */
  attachments: string[];
}

export type DecisionStatus = 'pending' | 'approved' | 'approved_with_conditions' | 'returned' | 'escalated';

export interface Decision {
  status: DecisionStatus;
  /** 決裁した日時（ISO 文字列） */
  at?: string;
  comment?: string;
  conditions?: string[];
  /** 条件付きで決裁したときに指示した両替など（以後の資金繰りに入る） */
  fundingFlows?: CashFlow[];
  /** まだ決裁していないが、実行する前提で数えるもの（銀行への返済など） */
  assumed?: boolean;
}

export interface Band {
  min: number;
  max: number;
  note?: string;
}

export interface Policy {
  /** 大きな投資と方針の例外を決める会議体 */
  escalationBody: string;
  /** その会議体の印に入れる1文字 */
  escalationSeal: string;
  /** 決裁上限を当てはめる案件（投資だけ／すべて） */
  authorityAppliesTo: 'investment' | 'all';
  /** 当日決済の両替に上乗せするコスト（bp） */
  sameDayFxPremiumBps: number;
  /** 当日決済で両替できる通貨（ほかは翌営業日） */
  sameDayFx: Currency[];
  bands: Record<AssetClass, Band>;
  /** 非公開資産（ファンド・非上場会社・美術品）＋未払込みの約束額 の上限（総資産に対する割合） */
  privateCap: number;
  /** 通貨ごとの安全水準（現地通貨） */
  buffers: Record<Currency, number>;
  /** 代表の決裁上限（円換算） */
  authorityLimitJPY: number;
  /** この日数以内に口座が変わった支払先は、折り返し確認を条件にする */
  payeeChangeDays: number;
  /** 売却のコストと税を見込んだ割引率（1週間以内に売れる資産） */
  saleHaircut: { listed_equity: number; bond: number };
  /** 国債の売却コスト（bp） */
  bondSaleBps: number;
}

/** 1 単位あたりの円（JPY は 1） */
export type FxRates = Record<Currency, number>;

/** 東京とニューヨークの時刻（'YYYY-MM-DDTHH:mm'） */
export interface DualTime {
  tokyo: string;
  ny: string;
}

/** 自社株の値動き */
export interface StockQuote {
  name: string;
  exchange: string;
  currency: Currency;
  prevClose: number;
  close: number;
  closedAt: DualTime;
  sharesHeld: number;
  sharesOutstanding: number;
}

/** 売買禁止期間（決算の前後など） */
export interface Blackout {
  from: string;
  to: string;
  reason: string;
}

/** 株を担保にした借入 */
export interface SecuredLoan {
  id: string;
  name: string;
  institution: string;
  currency: Currency;
  balance: number;
  rate: number;
  /** 担保に入れている自社株の数 */
  pledgedShares: number;
  /** 比率の目標・追加担保の基準・強制売却の基準 */
  targetLtv: number;
  callLtv: number;
  saleLtv: number;
  /** 追加の担保として数える割合 */
  advanceRate: { cash: number; treasury: number; equity: number };
  /** 追加の担保に回せる資産（同じ銀行にある米国債など） */
  pledgeableHoldings: string[];
  /** 追加担保の要求（あれば） */
  call?: { noticeAt: DualTime; deadline: DualTime };
}

/** 困る場面の時刻 */
export interface Scene {
  title: string;
  cause: string;
  fxCutoff: DualTime;
}

export interface Dataset {
  asOf: string;
  asOfTime: string;
  /** 同じ時刻のニューヨーク */
  asOfNy: string;
  fx: FxRates;
  holders: Holder[];
  institutions: Institution[];
  holdings: Holding[];
  liabilities: Liability[];
  creditLines: CreditLine[];
  flows: CashFlow[];
  requests: ApprovalRequest[];
  policy: Policy;
  stock: StockQuote;
  blackout: Blackout;
  securedLoans: SecuredLoan[];
  scene: Scene;
}
