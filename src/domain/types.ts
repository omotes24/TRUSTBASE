// TRUSTBASE のデータの形。金額はすべて「その資産の通貨（現地通貨）」の額で持ち、
// 表示のときに為替レートで換算する。日付は 'YYYY-MM-DD'。

export type Currency = 'JPY' | 'USD' | 'EUR' | 'GBP' | 'SGD';
export const CURRENCIES: readonly Currency[] = ['JPY', 'USD', 'EUR', 'GBP', 'SGD'];

export type CountryCode = 'JP' | 'US' | 'GB' | 'SG' | 'FR' | 'DE' | 'EU' | 'CH';

export type AssetClass =
  | 'family_business'
  | 'real_estate'
  | 'listed_equity'
  | 'bond'
  | 'fund'
  | 'private_company'
  | 'cash'
  | 'other';

/** 現金にするまでの目安。'hold' は売却しない前提（議決権・家族の住まいなど）。 */
export type LiquidityTier = 'today' | 'week' | 'year' | 'long' | 'hold';

export type ValuationMethod = 'balance' | 'market' | 'nav' | 'appraisal' | 'last_round' | 'book';

export type HolderId = 'office_jp' | 'office_sg' | 'gen1' | 'gen2' | 'gen3' | 'gen4';

export interface Holder {
  id: HolderId;
  name: string;
  short: string;
  kind: 'company' | 'person' | 'trust';
  generation?: 1 | 2 | 3 | 4;
  /** 代表（アナン）が資産管理会社として動かせるか */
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
  /** 予算のある支払い（改修費・分配など） */
  budget?: { label: string; total: number; usedBefore: number };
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
}

export interface Band {
  min: number;
  max: number;
  note?: string;
}

export interface Policy {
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

export interface Dataset {
  asOf: string;
  asOfTime: string;
  fx: FxRates;
  holders: Holder[];
  institutions: Institution[];
  holdings: Holding[];
  liabilities: Liability[];
  creditLines: CreditLine[];
  flows: CashFlow[];
  requests: ApprovalRequest[];
  policy: Policy;
}
