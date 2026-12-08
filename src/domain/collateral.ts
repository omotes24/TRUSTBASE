// 株を担保にした借入：担保の比率、追加担保の要求に応じるのに要る額、
// 締め切りに間に合う手段、株価がさらに下がったときにどこまで持ちこたえられるか。

import { endOfNextMonth, minutesBetween } from './dates';
import { forecast, isApproved, isOpen, statusOf, type Decisions, type Scenario } from './forecast';
import { convert, roundUpNice } from './money';
import type { ApprovalRequest, CashFlow, Currency, Dataset, DualTime, Holding, SecuredLoan } from './types';
import { CURRENCIES } from './types';

export type LtvStatus = 'ok' | 'call' | 'sale';

/** 比率の状態。基準35%を超えると追加担保、45%に届くと強制売却 */
export function ltvStatus(loan: SecuredLoan, ltv: number): LtvStatus {
  if (ltv >= loan.saleLtv - 1e-9) return 'sale';
  if (ltv > loan.callLtv + 1e-9) return 'call';
  return 'ok';
}

/** 比率がちょうど level になる株価 */
export function priceAtLtv(balance: number, shares: number, level: number, extraLending = 0): number {
  return Math.max(0, (balance / level - extraLending) / shares);
}

export function primaryLoan(d: Dataset): SecuredLoan | undefined {
  return d.securedLoans[0];
}

export function cureRequests(d: Dataset, loanId: string): ApprovalRequest[] {
  return d.requests.filter((r) => r.cureOf === loanId);
}

/** 決裁済みの返済の合計（借入の通貨） */
export function repaidFor(d: Dataset, decisions: Decisions, loan: SecuredLoan): number {
  return cureRequests(d, loan.id)
    .filter((r) => isApproved(statusOf(decisions, r.id)))
    .reduce((s, r) => s + convert(r.amount, r.currency, loan.currency, d.fx), 0);
}

export interface LoanState {
  loan: SecuredLoan;
  price: number;
  /** 担保の株の価値（株数 × 株価） */
  collateralValue: number;
  /** 決裁済みの返済 */
  repaid: number;
  balance: number;
  ltv: number;
  /** 前日の終値での比率（返済の前） */
  prevLtv: number;
  status: LtvStatus;
  /** 追加担保の基準・強制売却の基準に届く株価 */
  callPrice: number;
  salePrice: number;
  /** 今の株価から、それぞれに届くまでの下落率（すでに超えていれば負） */
  dropToCall: number;
  dropToSale: number;
}

export function loanState(
  d: Dataset,
  decisions: Decisions,
  loan: SecuredLoan,
  opts: { extraRepay?: number; price?: number } = {},
): LoanState {
  const price = opts.price ?? d.stock.close;
  const repaid = repaidFor(d, decisions, loan) + (opts.extraRepay ?? 0);
  const balance = Math.max(0, loan.balance - repaid);
  const collateralValue = loan.pledgedShares * price;
  const ltv = balance / collateralValue;
  const callPrice = priceAtLtv(balance, loan.pledgedShares, loan.callLtv);
  const salePrice = priceAtLtv(balance, loan.pledgedShares, loan.saleLtv);
  return {
    loan,
    price,
    collateralValue,
    repaid,
    balance,
    ltv,
    prevLtv: loan.balance / (loan.pledgedShares * d.stock.prevClose),
    status: ltvStatus(loan, ltv),
    callPrice,
    salePrice,
    dropToCall: 1 - callPrice / price,
    dropToSale: 1 - salePrice / price,
  };
}

export interface CureNeed {
  /** 返済で目標の比率に戻すのに要る額（ちょうど） */
  cash: number;
  /** 上3桁で切り上げた額（銀行に返す額） */
  cashRounded: number;
  /** 追加の担保で戻すときに要る、担保として数える額 */
  lending: number;
  /** その分を米国債で出すときの時価 */
  treasuryValue: number;
  /** その分を分散した株式で出すときの時価 */
  equityValue: number;
}

export function cureNeed(s: LoanState): CureNeed {
  const L = s.loan;
  if (s.status === 'ok') return { cash: 0, cashRounded: 0, lending: 0, treasuryValue: 0, equityValue: 0 };
  const cash = Math.max(0, s.balance - L.targetLtv * s.collateralValue);
  const lending = Math.max(0, s.balance / L.targetLtv - s.collateralValue);
  return {
    cash,
    cashRounded: roundUpNice(cash, 3),
    lending,
    treasuryValue: lending / L.advanceRate.treasury,
    equityValue: lending / L.advanceRate.equity,
  };
}

export interface Posture {
  balance: number;
  /** 追加の担保として数える額 */
  lending: number;
  ltv: number;
  status: LtvStatus;
  callPrice: number;
  salePrice: number;
  dropToCall: number;
  dropToSale: number;
}

/** 借入の残高 balance と追加の担保 lending のときの、比率と、次の要求・強制売却になる株価 */
export function postureOf(loan: SecuredLoan, price: number, balance: number, lending = 0): Posture {
  const ltv = balance / (loan.pledgedShares * price + lending);
  const callPrice = priceAtLtv(balance, loan.pledgedShares, loan.callLtv, lending);
  const salePrice = priceAtLtv(balance, loan.pledgedShares, loan.saleLtv, lending);
  return {
    balance,
    lending,
    ltv,
    status: ltvStatus(loan, ltv),
    callPrice,
    salePrice,
    dropToCall: 1 - callPrice / price,
    dropToSale: 1 - salePrice / price,
  };
}

export interface CureOptions {
  /** 1. 現金で返す */
  repay: Posture;
  /** 2. 米国債を担保に足す（米国債で足りるときだけ） */
  pledge?: Posture;
  /** 3. 返したうえで、米国債もすべて担保に足す */
  repayAndPledge?: Posture;
  treasuryValue: number;
  treasuryLending: number;
}

/**
 * 今日の要求に応じる手段ごとの、そのあとの強さ。
 * 担保の一部が株でなく米国債になると、株価が下がっても比率が上がりにくい。
 */
export function cureOptions(d: Dataset, loan: SecuredLoan): CureOptions {
  const st = loanState(d, {}, loan);
  const need = cureNeed(st);
  const treasuries = pledgeSources(d, loan).filter((p) => p.kind === 'treasury');
  const treasuryValue = treasuries.reduce((s, p) => s + p.value, 0);
  const treasuryLending = treasuries.reduce((s, p) => s + p.lending, 0);
  return {
    repay: postureOf(loan, st.price, st.balance - need.cashRounded),
    pledge: treasuryValue >= need.treasuryValue ? postureOf(loan, st.price, st.balance, need.lending) : undefined,
    repayAndPledge: treasuryLending > 0 ? postureOf(loan, st.price, st.balance - need.cashRounded, treasuryLending) : undefined,
    treasuryValue,
    treasuryLending,
  };
}

export interface PledgeSource {
  holding: Holding;
  kind: 'treasury' | 'equity';
  /** 時価（借入の通貨） */
  value: number;
  /** 担保として数える割合と額 */
  rate: number;
  lending: number;
}

/** 追加の担保に回せる資産（借入と同じ銀行にある米国債と株式） */
export function pledgeSources(d: Dataset, loan: SecuredLoan): PledgeSource[] {
  return loan.pledgeableHoldings.map((id) => {
    const h = d.holdings.find((x) => x.id === id);
    if (!h) throw new Error(`unknown holding ${id}`);
    const kind = h.assetClass === 'bond' ? 'treasury' : 'equity';
    const rate = loan.advanceRate[kind];
    const value = convert(h.value, h.currency, loan.currency, d.fx);
    return { holding: h, kind, value, rate, lending: value * rate };
  });
}

export interface CashSource {
  currency: Currency;
  /** 安全水準と来月末までの支払いを残して、今日動かせる額（現地通貨） */
  available: number;
  /** 借入の通貨に換えた額 */
  inLoan: number;
  /** 締め切りまでに借入の通貨で届くか（当日送金・当日決済の両替） */
  sameDay: boolean;
}

/**
 * 返済に回せる現金。来月末までの支払い（決裁済みのものを含む）と安全水準を残す。
 * まだ決裁していない返済は数えない（その額は比率の計算で借入から引く）。
 */
export function cashSources(d: Dataset, decisions: Decisions, loan: SecuredLoan, extra: CashFlow[] = []): CashSource[] {
  const pendingCures = cureRequests(d, loan.id)
    .filter((r) => isOpen(statusOf(decisions, r.id)))
    .map((r) => r.id);
  const s: Scenario = {
    horizonEnd: endOfNextMonth(d.asOf),
    includePending: false,
    conservative: true,
    callStress: false,
    inflowDelay: false,
    extra,
    excludeRequests: pendingCures,
  };
  const fc = forecast(d, decisions, s);
  return CURRENCIES.map((c) => {
    const available = Math.max(0, fc[c].min.balance - fc[c].buffer);
    return {
      currency: c,
      available,
      inLoan: convert(available, c, loan.currency, d.fx),
      sameDay: c === loan.currency || d.policy.sameDayFx.includes(c),
    };
  }).sort((a, b) => (a.currency === loan.currency ? -1 : b.currency === loan.currency ? 1 : b.inLoan - a.inLoan));
}

export type DefenseKey = 'cash' | 'treasury' | 'equity';

export interface DefenseStep {
  key: DefenseKey;
  /** ここまでの手段を使えば、比率を目標に戻せる最も低い株価 */
  price: number;
  /** 今の株価からの下落率 */
  drop: number;
  /** 使う現金と、追加の担保として数える額（借入の通貨） */
  cash: number;
  lending: number;
}

/**
 * 自社株を売らずに、どこまで持ちこたえられるか。
 * 手元の現金 → 米国債を担保に足す → 分散した株式も担保に足す、の順に積み上げる。
 */
export function defenseLadder(d: Dataset, decisions: Decisions, loan: SecuredLoan, extra: CashFlow[] = []): DefenseStep[] {
  const st = loanState(d, decisions, loan);
  const cash = cashSources(d, decisions, loan, extra)
    .filter((s) => s.sameDay)
    .reduce((s, x) => s + x.inLoan, 0);
  const pledges = pledgeSources(d, loan);
  const steps: DefenseStep[] = [];
  let lending = 0;
  const push = (key: DefenseKey) => {
    const price = priceAtLtv(Math.max(0, st.balance - cash), loan.pledgedShares, loan.targetLtv, lending);
    steps.push({ key, price, drop: 1 - price / st.price, cash, lending });
  };
  push('cash');
  for (const kind of ['treasury', 'equity'] as const) {
    const add = pledges.filter((p) => p.kind === kind).reduce((s, p) => s + p.lending, 0);
    if (add <= 0) continue;
    lending += add;
    push(kind);
  }
  return steps;
}

export interface StressRow {
  drop: number;
  price: number;
  ltv: number;
  status: LtvStatus;
  /** 返済だけで目標の比率に戻すのに要る額（要求が来ないなら0） */
  cashNeeded: number;
  /** 要求に応じられるか（手段を順に足したとき）。強制売却の水準では、銀行が先に売れる */
  coveredBy: Record<DefenseKey, boolean>;
}

/** まだ決裁していない返済の額（返したとみなすときに使う） */
export function pendingCureAmount(d: Dataset, decisions: Decisions, loan: SecuredLoan): number {
  return cureRequests(d, loan.id)
    .filter((r) => isOpen(statusOf(decisions, r.id)))
    .reduce((s, r) => s + convert(r.amount, r.currency, loan.currency, d.fx), 0);
}

/**
 * 株価がさらに下がったとき。今日の要求には応じたあと（まだ決裁していなければ、返済の案件どおりに返したとみなす）から数える。
 */
export function stressTable(
  d: Dataset,
  decisions: Decisions,
  loan: SecuredLoan,
  drops: number[] = [0, 0.1, 0.2, 0.3, 0.4, 0.5],
): StressRow[] {
  const st = loanState(d, decisions, loan, { extraRepay: pendingCureAmount(d, decisions, loan) });
  const ladder = defenseLadder(d, decisions, loan);
  return drops.map((drop) => {
    const price = st.price * (1 - drop);
    const value = loan.pledgedShares * price;
    const ltv = st.balance / value;
    const status = ltvStatus(loan, ltv);
    const cashNeeded = status === 'ok' ? 0 : Math.max(0, st.balance - loan.targetLtv * value);
    const ok = (key: DefenseKey) => {
      if (status === 'ok') return true;
      const step = ladder.find((x) => x.key === key);
      return step ? price >= step.price - 1e-9 : false;
    };
    return { drop, price, ltv, status, cashNeeded, coveredBy: { cash: ok('cash'), treasury: ok('treasury'), equity: ok('equity') } };
  });
}

export function inBlackout(d: Dataset, date: string = d.asOf): boolean {
  return date >= d.blackout.from && date <= d.blackout.to;
}

export interface SceneEvent {
  at: DualTime;
  kind: 'close' | 'notice' | 'now' | 'fx' | 'deadline';
  state: 'past' | 'now' | 'future';
  /** 今から何分後か（過ぎていれば負） */
  minutesFromNow: number;
}

/** 困る場面の時刻を、東京の時刻順に並べる */
export function sceneTimeline(d: Dataset): SceneEvent[] {
  const loan = primaryLoan(d);
  const now = d.asOfTime;
  const raw: Omit<SceneEvent, 'state' | 'minutesFromNow'>[] = [
    { at: d.stock.closedAt, kind: 'close' },
    ...(loan?.call ? [{ at: loan.call.noticeAt, kind: 'notice' as const }] : []),
    { at: { tokyo: d.asOfTime, ny: d.asOfNy }, kind: 'now' },
    { at: d.scene.fxCutoff, kind: 'fx' },
    ...(loan?.call ? [{ at: loan.call.deadline, kind: 'deadline' as const }] : []),
  ];
  return raw
    .map((e) => {
      const minutesFromNow = minutesBetween(now, e.at.tokyo);
      const state: SceneEvent['state'] = e.kind === 'now' ? 'now' : minutesFromNow < 0 ? 'past' : 'future';
      return { ...e, state, minutesFromNow };
    })
    .sort((a, b) => (a.at.tokyo < b.at.tokyo ? -1 : 1));
}
