import { describe, expect, it } from 'vitest';
import { DATASET as d, NEXT_COMMITTEE } from '../data/dataset';
import { assumeCures, evaluateRequest } from './approval';
import {
  cashSources,
  cureNeed,
  cureOptions,
  defenseLadder,
  inBlackout,
  loanState,
  pledgeSources,
  sceneTimeline,
  stressTable,
} from './collateral';
import { endOfNextMonth, formatDate, formatDateTimeW, formatDuration, minutesBetween, subtractBusinessDays } from './dates';
import { forecast, selectFlows, type Decisions, type Scenario } from './forecast';
import { planFunding } from './funding';
import { formatMoney, formatPct, formatPrice, formatShares, jpUnits, roundDownNice, roundUpNice } from './money';
import { byClass, privateExposure, spendable, totals } from './portfolio';
import type { ApprovalRequest } from './types';

const OKU = 1e8;
const M = 1e6;
const loan = d.securedLoans[0];

const scenario = (over: Partial<Scenario> = {}): Scenario => ({
  horizonEnd: endOfNextMonth(d.asOf),
  includePending: false,
  conservative: true,
  callStress: false,
  inflowDelay: false,
  extra: [],
  ...over,
});

const request = (id: string) => d.requests.find((r) => r.id === id)!;
const evaluate = (id: string | ApprovalRequest, decisions: Decisions = {}) =>
  evaluateRequest(d, decisions, typeof id === 'string' ? request(id) : id, NEXT_COMMITTEE);
const check = (id: string, key: string, decisions: Decisions = {}) => evaluate(id, decisions).checks.find((c) => c.key === key)!;

/** 返済（R-201）を、条件の両替とあわせて決裁した状態 */
const cured = (): Decisions => ({ 'R-201': { status: 'approved_with_conditions', fundingFlows: evaluate('R-201').fundingFlows } });

describe('書き方', () => {
  it('兆・億・万で書く', () => {
    expect(jpUnits(2_440_400_000_000)).toBe('2兆4,404億');
    expect(jpUnits(1068.8 * OKU)).toBe('1,069億');
    expect(jpUnits(272 * M)).toBe('2億7,200万');
    expect(jpUnits(9_999)).toBe('9,999');
  });

  it('通貨の記号・株価・株数', () => {
    expect(formatMoney(272 * M, 'USD')).toBe('$2億7,200万');
    expect(formatMoney(-23.35 * M, 'USD')).toBe('−$2,335万');
    expect(formatMoney(2 * M, 'SGD', { signed: true })).toBe('+S$200万');
    expect(formatPrice(64, 'USD')).toBe('$64.00');
    expect(formatShares(64 * M)).toBe('6,400万株');
    expect(formatPct(0.3662)).toBe('36.6%');
  });

  it('切り上げと切り捨ての桁', () => {
    expect(roundUpNice(271.2 * M, 3)).toBe(272 * M);
    expect(roundUpNice(73.35 * M)).toBe(74 * M);
    expect(roundDownNice(14.56 * M)).toBe(14 * M);
  });

  it('日付と時刻', () => {
    expect(endOfNextMonth('2026-12-08')).toBe('2027-01-31');
    expect(subtractBusinessDays('2026-12-15', 2)).toBe('2026-12-11');
    expect(formatDate('2026-12-18')).toBe('12月18日（金）');
    expect(formatDateTimeW('2026-12-09T04:00')).toBe('12月9日（水）4:00');
    expect(minutesBetween('2026-12-08T07:30', '2026-12-09T04:00')).toBe(1230);
    expect(formatDuration(1230)).toBe('20時間30分');
    expect(formatDuration(450)).toBe('7時間30分');
  });
});

describe('全資産', () => {
  it('総資産・借入・純資産', () => {
    const t = totals(d);
    expect(Math.round(t.assetsJPY / OKU)).toBe(24404);
    expect(Math.round(t.liabilitiesJPY / OKU)).toBe(2336);
    expect(Math.round(t.netJPY / OKU)).toBe(22068);
  });

  it('自社株が58.8%。種類ごとの比率の合計は100%', () => {
    const classes = byClass(d);
    expect(classes.reduce((s, g) => s + g.share, 0)).toBeCloseTo(1, 10);
    expect(classes.find((g) => g.key === 'own_company')!.share).toBeCloseTo(0.5875, 3);
  });

  it('非公開資産は未払込みの約束を含めて11.2%', () => {
    expect(privateExposure(d).share).toBeCloseTo(0.1119, 3);
  });

  it('8つの国と地域、5つの通貨、6つの名義', () => {
    expect(new Set(d.holdings.map((h) => h.country)).size).toBe(8);
    expect(new Set(d.holdings.map((h) => h.currency)).size).toBe(5);
    expect(d.holders).toHaveLength(6);
  });
});

describe('今日動かせるお金', () => {
  const s = spendable(d);

  it('財団・信託・定期預金を除く', () => {
    expect(s.byCurrency.USD).toBe(250 * M);
    expect(s.byCurrency.JPY).toBe(450 * OKU);
    expect(s.byCurrency.EUR).toBe(60 * M);
    expect(s.byCurrency.GBP).toBe(25 * M);
    expect(s.byCurrency.SGD).toBe(80 * M);
    expect(Math.round(s.totalJPY / OKU)).toBe(1069);
  });

  it('現金・預金の全体 = 動かせるお金 + 除いたもの', () => {
    const ex = s.excluded;
    expect(s.allCashJPY).toBeCloseTo(s.totalJPY + ex.restricted + ex.timeDeposit + ex.pledged, 3);
    expect(Math.round(ex.restricted / OKU)).toBe(243);
  });
});

describe('担保（株を担保にした借入）', () => {
  const st = loanState(d, {}, loan);

  it('株価が18%下がり、比率が30.0%から36.6%になって基準を超える', () => {
    expect(d.stock.close / d.stock.prevClose - 1).toBeCloseTo(-0.18, 3);
    expect(st.prevLtv).toBeCloseTo(0.3003, 4);
    expect(st.ltv).toBeCloseTo(0.3662, 4);
    expect(st.status).toBe('call');
    expect(st.callPrice).toBeCloseTo(66.96, 2);
    expect(st.salePrice).toBeCloseTo(52.08, 2);
  });

  it('不足：返すなら$2億7,200万、米国債なら時価$9億5,200万', () => {
    const need = cureNeed(st);
    expect(need.cash).toBeCloseTo(271.2 * M, 0);
    expect(need.cashRounded).toBe(272 * M);
    expect(need.treasuryValue).toBeCloseTo(951.58 * M, -4);
    expect(need.equityValue).toBeGreaterThan(pledgeSources(d, loan).find((p) => p.kind === 'equity')!.value);
  });

  it('返済を決裁すると、比率は29.98%に戻り、次の要求は$54.82', () => {
    const after = loanState(d, cured(), loan);
    expect(after.balance).toBe(1228 * M);
    expect(after.ltv).toBeCloseTo(0.2998, 4);
    expect(after.status).toBe('ok');
    expect(after.callPrice).toBeCloseTo(54.82, 2);
    expect(after.salePrice).toBeCloseTo(42.64, 2);
  });

  it('締め切りに間に合う現金：シンガポールドルは翌営業日なので数えない', () => {
    const sources = cashSources(d, {}, loan);
    expect(sources[0].currency).toBe('USD');
    expect(sources.find((s) => s.currency === 'SGD')!.sameDay).toBe(false);
    const total = sources.filter((s) => s.sameDay).reduce((s, x) => s + x.inLoan, 0);
    expect(total / M).toBeCloseTo(561.4, 1);
  });

  it('自社株を売らずに戻せる下落幅：現金で23.6%、米国債も足して51.5%', () => {
    const ladder = defenseLadder(d, {}, loan);
    expect(ladder.map((s) => s.key)).toEqual(['cash', 'treasury', 'equity']);
    expect(ladder[0].drop).toBeCloseTo(0.236, 3);
    expect(ladder[0].price).toBeCloseTo(48.88, 2);
    expect(ladder[1].drop).toBeCloseTo(0.515, 3);
    expect(ladder[2].drop).toBeCloseTo(0.668, 3);
  });

  it('現金で返しても、持ちこたえられる下落幅は変わらない（現金が借入に移るだけ）', () => {
    const before = defenseLadder(d, {}, loan);
    const after = defenseLadder(d, cured(), loan);
    before.forEach((s, i) => expect(after[i].price).toBeCloseTo(s.price, 1));
  });

  it('手段ごとの強さ：米国債を担保に足すほうが、強制売却になる株価が低い', () => {
    const o = cureOptions(d, loan);
    expect(o.repay.ltv).toBeCloseTo(0.2998, 4);
    expect(o.repay.callPrice).toBeCloseTo(54.82, 2);
    expect(o.repay.salePrice).toBeCloseTo(42.64, 2);
    expect(o.pledge!.ltv).toBeCloseTo(0.3, 6);
    expect(o.pledge!.callPrice).toBeCloseTo(52.84, 2);
    expect(o.pledge!.salePrice).toBeCloseTo(37.96, 2);
    expect(o.repayAndPledge!.salePrice).toBeCloseTo(24.83, 2);
    expect(o.repayAndPledge!.dropToSale).toBeCloseTo(0.612, 3);
  });

  it('株価がさらに下がったら（今日の返済のあと）：20%なら現金で、30%なら米国債も足して応じる', () => {
    const rows = stressTable(d, {}, loan);
    expect(rows[0]).toMatchObject({ drop: 0, status: 'ok', cashNeeded: 0 });
    expect(rows.find((r) => r.drop === 0.1)!.status).toBe('ok');
    const r20 = rows.find((r) => r.drop === 0.2)!;
    expect(r20.status).toBe('call');
    expect(r20.coveredBy.cash).toBe(true);
    const r30 = rows.find((r) => r.drop === 0.3)!;
    expect(r30.cashNeeded / M).toBeCloseTo(367.8, 1);
    expect(r30.coveredBy).toEqual({ cash: false, treasury: true, equity: true });
    // 33.4%を超えると、強制売却の水準
    expect(rows.find((r) => r.drop === 0.4)!.status).toBe('sale');
  });

  it('決裁しても前提にしても、株価がさらに下がったときの表は同じ', () => {
    expect(stressTable(d, cured(), loan)).toEqual(stressTable(d, {}, loan));
  });

  it('時刻：両替の締め切りまで7時間30分、銀行の締め切りまで20時間30分。自社株は売買禁止期間', () => {
    const t = sceneTimeline(d);
    expect(t.map((e) => e.kind)).toEqual(['close', 'notice', 'now', 'fx', 'deadline']);
    expect(t.find((e) => e.kind === 'fx')!.minutesFromNow).toBe(450);
    expect(t.find((e) => e.kind === 'deadline')!.minutesFromNow).toBe(1230);
    expect(t.filter((e) => e.state === 'past').map((e) => e.kind)).toEqual(['close', 'notice']);
    expect(inBlackout(d)).toBe(true);
  });
});

describe('資金繰り', () => {
  it('銀行への返済は、決裁の前でも出ていくお金として数える', () => {
    const flows = selectFlows(d, {}, scenario());
    const cure = flows.find((f) => f.requestId === 'R-201')!;
    expect(cure).toMatchObject({ date: d.asOf, amount: -272 * M, category: 'loan', certainty: 'scheduled' });
    expect(flows.some((f) => f.requestId === 'R-202')).toBe(false);
  });

  it('返済だけで、米ドルが今日のうちに安全水準を下回る', () => {
    const fc = forecast(d, {}, scenario());
    expect(fc.USD.firstBreach).toBe(d.asOf);
    expect(fc.USD.min).toEqual({ date: '2026-12-21', balance: -23.35 * M });
    for (const c of ['JPY', 'EUR', 'GBP', 'SGD'] as const) expect(fc[c].shortfall).toBe(0);
  });

  it('手当て：今日15:00までに、円から米ドルへ当日決済で$7,400万', () => {
    const [need] = planFunding(d, forecast(d, {}, scenario()));
    expect(need.currency).toBe('USD');
    expect(need.needed).toBe(74 * M);
    expect(need.steps).toHaveLength(1);
    const s = need.steps[0];
    expect(s).toMatchObject({ kind: 'fx', from: 'JPY', to: 'USD', amountTo: 74 * M, executeBy: d.asOf, sameDay: true });
    expect(s.cutoff?.tokyo).toBe('2026-12-08T15:00');
    // 円と米ドルの3bpに、当日決済の3bpを足す
    expect(s.costJPY).toBeCloseTo(74 * M * 152.4 * 0.0006, 0);
  });

  it('今日のうちに要るときは、決済が翌営業日のシンガポールドルを使わない', () => {
    const fc = forecast(d, {}, scenario({ extra: [{ id: 'X', date: d.asOf, currency: 'USD', amount: -700 * M, label: '試算', category: 'investment', certainty: 'scheduled', holder: 'self', hypothetical: true }] }));
    const [need] = planFunding(d, fc);
    expect(need.steps.some((s) => s.from === 'SGD')).toBe(false);
    expect(need.uncovered).toBeGreaterThan(0);
  });

  it('返済を条件付きで決裁すると、両替が入り、来月末まで米ドルが足りる', () => {
    const fc = forecast(d, cured(), scenario());
    expect(fc.USD.shortfall).toBe(0);
    expect(fc.USD.min.balance).toBeCloseTo(50.65 * M, 0);
  });

  it('差し戻した返済は数えない', () => {
    const fc = forecast(d, { 'R-201': { status: 'returned' } }, scenario());
    expect(fc.USD.shortfall).toBe(0);
  });

  it('保守的に見ると、見込みの入金は数えない', () => {
    const loose = selectFlows(d, {}, scenario({ conservative: false, horizonEnd: '2027-03-08' }));
    const strict = selectFlows(d, {}, scenario({ horizonEnd: '2027-03-08' }));
    expect(loose.some((f) => f.certainty === 'expected' && f.amount > 0)).toBe(true);
    expect(strict.some((f) => f.certainty === 'expected' && f.amount > 0)).toBe(false);
  });

  it('払込請求の前倒しは、未払込額の25%を10日後に足す', () => {
    const usd = selectFlows(d, {}, scenario({ callStress: true })).find((f) => f.id === 'STRESS-F1')!;
    expect(usd.date).toBe('2026-12-18');
    expect(usd.amount).toBe(-52.5 * M);
  });

  it('入金の遅れは、入金だけを2週間後ろにずらす', () => {
    const flows = selectFlows(d, {}, scenario({ inflowDelay: true }));
    expect(flows.find((f) => f.label === '米国の短期国債の償還')!.date).toBe('2027-01-14');
    expect(flows.find((f) => f.requestId === 'R-201')!.date).toBe(d.asOf);
  });
});

describe('承認の判定（6つの点）', () => {
  it('5件の判定', () => {
    expect(evaluate('R-201').verdict).toBe('conditional');
    expect(evaluate('R-202').verdict).toBe('conditional');
    expect(evaluate('R-203').verdict).toBe('conditional');
    expect(evaluate('R-204').verdict).toBe('council');
    expect(evaluate('R-205').verdict).toBe('ok');
    expect(evaluate('R-205').checks.map((c) => c.key)).toEqual(['funds', 'collateral', 'policy', 'authority', 'payee', 'fx']);
  });

  it('返済：比率が30.0%に戻る。条件は今日15:00までの両替', () => {
    const e = evaluate('R-201');
    expect(e.collateral!.after).toBeCloseTo(0.2998, 4);
    expect(check('R-201', 'collateral').status).toBe('ok');
    expect(check('R-201', 'authority').status).toBe('ok');
    expect(e.conditions).toEqual(['今日15:00（東京）までに円から米ドルへ$7,400万（約113億円）を当日決済で両替する。']);
    expect(e.assumedCures).toEqual([]);
    expect(e.alternatives[0]).toContain('米国債を時価$9億5,200万分、担保に足す');
  });

  it('ほかの案件は、返済とその両替を実行する前提で数える', () => {
    const e = evaluate('R-202');
    expect(e.assumedCures.map((r) => r.id)).toEqual(['R-201']);
    expect(e.conditions[0]).toContain('12月11日（金）までに円から米ドルへ$2,500万');
    // 払うと、追加担保の要求に回せる現金が$2,500万減る
    expect((e.collateral!.cashBefore - e.collateral!.cashAfter) / M).toBeCloseTo(25, 6);
  });

  it('前提にした返済は、決裁の記録には入らない', () => {
    const { decisions, assumed } = assumeCures(d, {});
    expect(assumed.map((r) => r.id)).toEqual(['R-201']);
    expect(decisions['R-201']).toMatchObject({ status: 'approved_with_conditions', assumed: true });
  });

  it('新しい投資：比率が基準を超えている間は投資委員会。先に返済を決裁する案を示す', () => {
    const e = evaluate('R-204');
    expect(check('R-204', 'collateral').status).toBe('ng');
    expect(check('R-204', 'authority').status).toBe('ok');
    expect(e.alternatives[0]).toContain('R-201');
    expect(e.alternatives.join('')).toContain('投資委員会（12月11日）');
  });

  it('返済を決裁すると、止めていた投資は条件付きで承認できる', () => {
    const e = evaluate('R-204', cured());
    expect(e.verdict).toBe('conditional');
    expect(e.checks.find((c) => c.key === 'collateral')!.status).toBe('ok');
  });

  it('改修工事：口座変更の確かめが最初の条件', () => {
    const e = evaluate('R-203');
    expect(check('R-203', 'payee').status).toBe('warn');
    expect(e.conditions[0]).toContain('折り返し');
  });

  it('投資の決裁上限（50億円）を超えると、投資委員会', () => {
    const big = { ...request('R-204'), id: 'X-1', amount: 40 * M };
    const e = evaluate(big, cured());
    expect(e.checks.find((c) => c.key === 'authority')!.status).toBe('ng');
    expect(e.verdict).toBe('council');
  });

  it('非公開資産の上限を超える出資には、減らした額の案を示す', () => {
    const big = { ...request('R-204'), id: 'X-2', amount: 200 * M };
    const e = evaluate(big, cured());
    expect(e.checks.find((c) => c.key === 'policy')!.status).toBe('ng');
    expect(e.impact.privateAfter).toBeGreaterThan(d.policy.privateCap);
    expect(e.alternatives.join('')).toMatch(/出資を\$.+以下にすれば、方針の範囲に収まります。/);
  });

  it('支払いには金額の上限がない（投資だけに上限）', () => {
    const big = { ...request('R-205'), id: 'X-3', amount: 60 * OKU, budget: undefined };
    expect(evaluate(big).checks.find((c) => c.key === 'authority')!.status).toBe('ok');
  });
});
