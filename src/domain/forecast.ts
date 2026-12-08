// 通貨ごとの残高を、今日から先の日付まで並べる。

import { addDays } from './dates';
import { holderOf, spendable } from './portfolio';
import type { ApprovalRequest, CashFlow, Currency, Dataset, Decision, DecisionStatus } from './types';
import { CURRENCIES } from './types';

export interface Scenario {
  /** この日まで（含む）を見る */
  horizonEnd: string;
  /** 承認待ち・投資委員会待ちの案件も実行するとみなす */
  includePending: boolean;
  /** 見込みの入金は数えない（出金は数える） */
  conservative: boolean;
  /** ファンドの未払込額の25%が10日後に請求される */
  callStress: boolean;
  /** 入金が2週間遅れる */
  inflowDelay: boolean;
  /** 試算のために足す入出金 */
  extra: CashFlow[];
  /** 数えない案件（承認の判定で、その案件だけを外して比べるため） */
  excludeRequests?: string[];
}

export const STRESS_CALL_SHARE = 0.25;
export const STRESS_CALL_AFTER_DAYS = 10;
export const INFLOW_DELAY_DAYS = 14;

export type Decisions = Record<string, Decision>;

export function statusOf(decisions: Decisions, id: string): DecisionStatus {
  return decisions[id]?.status ?? 'pending';
}

export function isApproved(status: DecisionStatus): boolean {
  return status === 'approved' || status === 'approved_with_conditions';
}

export function isOpen(status: DecisionStatus): boolean {
  return status === 'pending' || status === 'escalated';
}

/** 案件を出金の形にする */
export function requestFlow(r: ApprovalRequest, approved: boolean): CashFlow {
  return {
    id: `REQ-${r.id}`,
    date: r.date,
    currency: r.currency,
    amount: -r.amount,
    label: r.title,
    category: r.category ?? (r.cureOf ? 'loan' : r.kind === 'investment' ? 'investment' : r.fromCommitment ? 'capital_call' : 'family'),
    certainty: approved ? 'confirmed' : 'scheduled',
    holder: r.holder,
    requestId: r.id,
  };
}

export function selectFlows(d: Dataset, decisions: Decisions, s: Scenario): CashFlow[] {
  const out: CashFlow[] = [];

  for (const f of d.flows) {
    if (s.conservative && f.amount > 0 && f.certainty === 'expected') continue;
    out.push(f);
  }

  for (const r of d.requests) {
    if (s.excludeRequests?.includes(r.id)) continue;
    const st = statusOf(decisions, r.id);
    if (st === 'returned') continue;
    const approved = isApproved(st);
    // 銀行への返済は、決裁の前でも必ず出ていくお金として数える（払わなければ担保の株が売られる）
    if (approved || s.includePending || r.cureOf) out.push(requestFlow(r, approved));
    if (approved) out.push(...(decisions[r.id]?.fundingFlows ?? []));
  }

  if (s.callStress) {
    for (const h of d.holdings) {
      if (!h.uncalled || !holderOf(d, h.holder).usableByOffice) continue;
      out.push({
        id: `STRESS-${h.id}`,
        date: addDays(d.asOf, STRESS_CALL_AFTER_DAYS),
        currency: h.currency,
        amount: -h.uncalled * STRESS_CALL_SHARE,
        label: `${h.name}の払込請求の前倒し（想定）`,
        category: 'capital_call',
        certainty: 'expected',
        holder: h.holder,
        hypothetical: true,
      });
    }
  }

  out.push(...s.extra);

  const shifted = s.inflowDelay
    ? out.map((f) =>
        f.amount > 0 && f.category !== 'fx' && !f.hypothetical ? { ...f, date: addDays(f.date, INFLOW_DELAY_DAYS) } : f,
      )
    : out;

  // 今日の入出金（当日の返済や当日決済の両替）も数える
  return shifted
    .filter((f) => f.date >= d.asOf && f.date <= s.horizonEnd)
    .sort((a, b) => (a.date === b.date ? b.amount - a.amount : a.date < b.date ? -1 : 1));
}

export interface ForecastPoint {
  date: string;
  balance: number;
  flows: CashFlow[];
}

export interface CurrencyForecast {
  currency: Currency;
  start: number;
  buffer: number;
  /** 先頭は今日の残高。以降、入出金のある日ごとに1点 */
  points: ForecastPoint[];
  min: { date: string; balance: number };
  /** 初めて安全水準を下回る日 */
  firstBreach?: string;
  /** 安全水準まで足りない額（0 なら足りている） */
  shortfall: number;
  end: number;
  inflow: number;
  outflow: number;
}

export type Forecast = Record<Currency, CurrencyForecast>;

export function forecast(d: Dataset, decisions: Decisions, s: Scenario): Forecast {
  const start = spendable(d).byCurrency;
  const flows = selectFlows(d, decisions, s);
  const result = {} as Forecast;

  for (const c of CURRENCIES) {
    const buffer = d.policy.buffers[c];
    let balance = start[c];
    const points: ForecastPoint[] = [{ date: d.asOf, balance, flows: [] }];
    let inflow = 0;
    let outflow = 0;
    const mine = flows.filter((f) => f.currency === c);
    const dates = [...new Set(mine.map((f) => f.date))];
    for (const date of dates) {
      const day = mine.filter((f) => f.date === date);
      for (const f of day) {
        balance += f.amount;
        if (f.amount > 0) inflow += f.amount;
        else outflow += -f.amount;
      }
      points.push({ date, balance, flows: day });
    }
    let min = points[0];
    for (const p of points) if (p.balance < min.balance - 1e-6) min = p;
    const breach = points.find((p) => p.balance < buffer - 1e-6);
    result[c] = {
      currency: c,
      start: start[c],
      buffer,
      points,
      min: { date: min.date, balance: min.balance },
      firstBreach: breach?.date,
      shortfall: Math.max(0, buffer - min.balance),
      end: balance,
      inflow,
      outflow,
    };
  }
  return result;
}
