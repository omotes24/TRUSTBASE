// 足りない通貨への手当て案：①他通貨の余剰から両替 → ②同じ通貨の国債を売却 → ③融資枠。
// 使っていない現金から先に回し、運用中の資産はなるべく崩さない。
// 今日のうちに要るときは、当日決済できる両替だけを使う（国債の売却は翌営業日の受け渡しで間に合わない）。

import { subtractBusinessDays } from './dates';
import { CURRENCY_NAME } from './labels';
import { convert, roundDownNice, roundUpNice, toJPY } from './money';
import type { Forecast } from './forecast';
import { holderOf } from './portfolio';
import type { CashFlow, Currency, Dataset, DualTime } from './types';
import { CURRENCIES } from './types';

export type FundingKind = 'fx' | 'bond' | 'credit';

export interface FundingStep {
  kind: FundingKind;
  from: Currency;
  to: Currency;
  /** 足りない通貨での額 */
  amountTo: number;
  /** 出どころの通貨での額 */
  amountFrom: number;
  costJPY: number;
  executeBy: string;
  /** 当日決済の両替（締め切りの時刻がある） */
  sameDay?: boolean;
  cutoff?: DualTime;
  label: string;
}

export interface FundingNeed {
  currency: Currency;
  /** 実行しやすいように上2桁で切り上げた必要額 */
  needed: number;
  shortfall: number;
  breachDate: string;
  executeBy: string;
  steps: FundingStep[];
  uncovered: number;
}

export function fxCostBps(a: Currency, b: Currency): number {
  const key = [a, b].sort().join('/');
  const table: Record<string, number> = { 'JPY/USD': 3, 'SGD/USD': 4, 'EUR/GBP': 4 };
  return table[key] ?? 6;
}

export function planFunding(d: Dataset, fc: Forecast): FundingNeed[] {
  const needs = CURRENCIES.filter((c) => fc[c].shortfall > 0).sort((a, b) =>
    (fc[a].firstBreach ?? '') < (fc[b].firstBreach ?? '') ? -1 : 1,
  );
  if (needs.length === 0) return [];

  // 余剰：期間中の最低残高のうち、安全水準を超える分
  const surplus = Object.fromEntries(
    CURRENCIES.map((c) => [c, fc[c].shortfall > 0 ? 0 : Math.max(0, fc[c].min.balance - fc[c].buffer)]),
  ) as Record<Currency, number>;

  // 1週間以内に売れる国債（資産管理会社と投資会社の分）
  const bondCap = Object.fromEntries(CURRENCIES.map((c) => [c, 0])) as Record<Currency, number>;
  for (const h of d.holdings) {
    if (h.assetClass === 'bond' && h.liquidity === 'week' && holderOf(d, h.holder).usableByOffice) {
      bondCap[h.currency] += h.value * (1 - d.policy.saleHaircut.bond);
    }
  }

  const credit = d.creditLines[0];
  let creditLeft = credit ? credit.limit - credit.drawn : 0; // credit.currency 建て

  return needs.map((c) => {
    const breachDate = fc[c].firstBreach ?? d.asOf;
    const latest = (n: number) => {
      const day = subtractBusinessDays(breachDate, n);
      return day < d.asOf ? d.asOf : day;
    };
    // 今日のうちに足りなくなる：当日決済の両替だけが間に合う
    const today = breachDate <= d.asOf;
    const sameDayOk = (s: Currency) => !today || d.policy.sameDayFx.includes(s);
    const bps = (s: Currency) => fxCostBps(s, c) + (today ? d.policy.sameDayFxPremiumBps : 0);
    const needed = roundUpNice(fc[c].shortfall);
    let remaining = needed;
    const steps: FundingStep[] = [];

    const sources = CURRENCIES.filter((s) => s !== c && surplus[s] > 0 && sameDayOk(s)).sort(
      (a, b) => bps(a) - bps(b) || toJPY(surplus[b], b, d.fx) - toJPY(surplus[a], a, d.fx),
    );
    for (const s of sources) {
      if (remaining <= 0) break;
      const available = convert(surplus[s], s, c, d.fx);
      const take = available >= remaining ? remaining : roundDownNice(available);
      if (take <= 0) continue;
      const from = convert(take, c, s, d.fx);
      surplus[s] -= from;
      remaining -= take;
      steps.push({
        kind: 'fx',
        from: s,
        to: c,
        amountTo: take,
        amountFrom: from,
        costJPY: (toJPY(from, s, d.fx) * bps(s)) / 10_000,
        executeBy: today ? d.asOf : latest(2),
        sameDay: today,
        cutoff: today ? d.scene.fxCutoff : undefined,
        label: today
          ? `${CURRENCY_NAME[s]}から${CURRENCY_NAME[c]}へ当日決済で両替`
          : `${CURRENCY_NAME[s]}から${CURRENCY_NAME[c]}へ両替`,
      });
    }

    if (remaining > 0 && bondCap[c] > 0 && !today) {
      const take = Math.min(remaining, bondCap[c]);
      bondCap[c] -= take;
      remaining -= take;
      steps.push({
        kind: 'bond',
        from: c,
        to: c,
        amountTo: take,
        amountFrom: take,
        costJPY: (toJPY(take, c, d.fx) * d.policy.bondSaleBps) / 10_000,
        executeBy: latest(3),
        label: `${CURRENCY_NAME[c]}建ての国債を売却`,
      });
    }

    if (remaining > 0 && credit && creditLeft > 0 && !today) {
      const available = convert(creditLeft, credit.currency, c, d.fx);
      const take = Math.min(remaining, available);
      creditLeft -= convert(take, c, credit.currency, d.fx);
      remaining -= take;
      steps.push({
        kind: 'credit',
        from: c,
        to: c,
        amountTo: take,
        amountFrom: take,
        costJPY: (toJPY(take, c, d.fx) * credit.rate * 30) / 365,
        executeBy: latest(2),
        label: `融資枠から${CURRENCY_NAME[c]}で借り入れ（30日分の利息）`,
      });
    }

    return {
      currency: c,
      needed,
      shortfall: fc[c].shortfall,
      breachDate,
      executeBy: steps[0]?.executeBy ?? latest(2),
      steps,
      uncovered: Math.max(0, remaining),
    };
  });
}

/** 手当て案を、資金繰りに入れる入出金にする（条件付きで決裁したとき） */
export function fundingToFlows(need: FundingNeed, requestId: string): CashFlow[] {
  const flows: CashFlow[] = [];
  need.steps.forEach((s, i) => {
    const base = {
      date: s.executeBy,
      category: 'fx' as const,
      certainty: 'scheduled' as const,
      holder: 'office_jp' as const,
      requestId,
    };
    if (s.kind === 'fx') {
      flows.push({ ...base, id: `FUND-${requestId}-${i}-out`, currency: s.from, amount: -s.amountFrom, label: `${CURRENCY_NAME[s.to]}への両替（${requestId}の手当て）` });
    }
    flows.push({ ...base, id: `FUND-${requestId}-${i}-in`, currency: s.to, amount: s.amountTo, label: `${s.label}（${requestId}の手当て）` });
  });
  return flows;
}
