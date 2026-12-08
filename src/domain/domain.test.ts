import { describe, expect, it } from 'vitest';
import { DATASET as d, NEXT_FAMILY_COUNCIL } from '../data/dataset';
import { evaluateRequest } from './approval';
import { endOfNextMonth, formatDate, subtractBusinessDays } from './dates';
import { forecast, selectFlows, type Decisions, type Scenario } from './forecast';
import { planFunding } from './funding';
import { formatMoney, formatPct, jpUnits, roundDownNice, roundUpNice } from './money';
import { byClass, privateExposure, spendable, totals } from './portfolio';

const OKU = 1e8;
const M = 1e6;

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

describe('金額の書き方', () => {
  it('兆・億・万で書く', () => {
    expect(jpUnits(1_201_710_000_000)).toBe('1兆2,017億');
    expect(jpUnits(459.7 * OKU)).toBe('460億');
    expect(jpUnits(27.43 * OKU)).toBe('27億4,300万');
    expect(jpUnits(2.4 * M)).toBe('240万');
    expect(jpUnits(9_999)).toBe('9,999');
  });

  it('通貨の記号と符号をつける', () => {
    expect(formatMoney(460 * OKU, 'JPY')).toBe('460億円');
    expect(formatMoney(134 * M, 'USD')).toBe('$1億3,400万');
    expect(formatMoney(-2.4 * M, 'GBP')).toBe('−£240万');
    expect(formatMoney(2 * M, 'SGD', { signed: true })).toBe('+S$200万');
    expect(formatPct(0.398)).toBe('39.8%');
    expect(formatPct(-0.0004)).toBe('0.0%');
  });

  it('手当ての額は上2桁で切り上げ、上限は切り捨てる', () => {
    expect(roundUpNice(2_160_000)).toBe(2_200_000);
    expect(roundUpNice(85_450_000)).toBe(86_000_000);
    expect(roundDownNice(14_560_000)).toBe(14_000_000);
  });

  it('日付', () => {
    expect(endOfNextMonth('2026-12-08')).toBe('2027-01-31');
    expect(subtractBusinessDays('2026-12-31', 2)).toBe('2026-12-29');
    expect(subtractBusinessDays('2027-01-04', 2)).toBe('2026-12-31');
    expect(formatDate('2026-12-18')).toBe('12月18日（金）');
  });
});

describe('全資産', () => {
  it('総資産・借入・純資産', () => {
    const t = totals(d);
    expect(Math.round(t.assetsJPY / OKU)).toBe(12478);
    expect(Math.round(t.liabilitiesJPY / OKU)).toBe(461);
    expect(Math.round(t.netJPY / OKU)).toBe(12017);
  });

  it('種類ごとの比率の合計は100%', () => {
    const sum = byClass(d).reduce((s, g) => s + g.share, 0);
    expect(sum).toBeCloseTo(1, 10);
  });

  it('非公開資産は未払込みの約束を含めて13.8%', () => {
    expect(privateExposure(d).share).toBeCloseTo(0.1382, 3);
  });
});

describe('Q1 今日動かせるお金', () => {
  const s = spendable(d);

  it('資産管理会社と投資会社の現金から、担保を引く', () => {
    expect(s.byCurrency.JPY).toBe(160 * OKU);
    expect(s.byCurrency.USD).toBe(134 * M);
    expect(s.byCurrency.EUR).toBe(26 * M);
    expect(s.byCurrency.GBP).toBe(5 * M);
    expect(s.byCurrency.SGD).toBe(38 * M);
    expect(Math.round(s.totalJPY / OKU)).toBe(460);
  });

  it('家族全体の現金 = 動かせるお金 + 除いたもの', () => {
    const ex = s.excluded;
    expect(s.familyCashJPY).toBeCloseTo(s.totalJPY + ex.personal + ex.trust + ex.timeDeposit + ex.pledged, 3);
  });

  it('1週間以内なら、定期預金と上場株式・国債の売却で約2,900億円', () => {
    expect(Math.round(s.withinWeekJPY / OKU)).toBe(2908);
  });
});

describe('Q2 資金繰り', () => {
  it('予定どおりなら来月末まで、どの通貨も安全水準を保つ', () => {
    const fc = forecast(d, {}, scenario());
    for (const c of ['JPY', 'USD', 'EUR', 'GBP', 'SGD'] as const) expect(fc[c].shortfall).toBe(0);
    expect(fc.GBP.min.date).toBe('2027-01-29');
    expect(fc.GBP.min.balance).toBeCloseTo(2.24 * M, 0);
  });

  it('承認待ちをすべて実行すると、英ポンドとシンガポールドルが下回る', () => {
    const fc = forecast(d, {}, scenario({ includePending: true }));
    expect(fc.GBP.firstBreach).toBe('2026-12-31');
    expect(fc.SGD.firstBreach).toBe('2027-01-15');
    expect(fc.USD.shortfall).toBe(0);
  });

  it('手当て案：ユーロから英ポンド、米ドルからシンガポールドルへ両替', () => {
    const needs = planFunding(d, forecast(d, {}, scenario({ includePending: true })));
    expect(needs.map((n) => n.currency)).toEqual(['GBP', 'SGD']);
    expect(needs[0].steps[0]).toMatchObject({ kind: 'fx', from: 'EUR', to: 'GBP', amountTo: 2.2 * M, executeBy: '2026-12-29' });
    expect(needs[1].steps[0]).toMatchObject({ kind: 'fx', from: 'USD', to: 'SGD', amountTo: 86 * M, executeBy: '2027-01-13' });
    expect(needs.every((n) => n.uncovered === 0)).toBe(true);
  });

  it('保守的に見ると、見込みの入金は数えない', () => {
    const loose = selectFlows(d, {}, scenario({ conservative: false, horizonEnd: '2027-03-08' }));
    const strict = selectFlows(d, {}, scenario({ horizonEnd: '2027-03-08' }));
    expect(loose.some((f) => f.certainty === 'expected' && f.amount > 0)).toBe(true);
    expect(strict.some((f) => f.certainty === 'expected' && f.amount > 0)).toBe(false);
  });

  it('払込請求の前倒しは、未払込額の25%を10日後に足す', () => {
    const flows = selectFlows(d, {}, scenario({ callStress: true }));
    const usd = flows.find((f) => f.id === 'STRESS-F1')!;
    expect(usd.date).toBe('2026-12-18');
    expect(usd.amount).toBe(-42.5 * M);
  });

  it('入金の遅れは、入金だけを2週間後ろにずらす', () => {
    const flows = selectFlows(d, {}, scenario({ inflowDelay: true }));
    expect(flows.find((f) => f.label === '家業の事業会社の中間配当')!.date).toBe('2026-12-24');
  });

  it('差し戻した案件は、承認待ちを含めても数えない', () => {
    const decisions: Decisions = { 'R-103': { status: 'returned' } };
    const fc = forecast(d, decisions, scenario({ includePending: true }));
    expect(fc.SGD.shortfall).toBe(0);
  });
});

describe('Q3 承認の判定', () => {
  const verdict = (id: string, decisions: Decisions = {}) => evaluateRequest(d, decisions, request(id), NEXT_FAMILY_COUNCIL);

  it('6件の判定', () => {
    expect(verdict('R-101').verdict).toBe('ok');
    expect(verdict('R-102').verdict).toBe('conditional');
    expect(verdict('R-103').verdict).toBe('council');
    expect(verdict('R-104').verdict).toBe('ok');
    expect(verdict('R-105').verdict).toBe('council');
    expect(verdict('R-106').verdict).toBe('ok');
  });

  it('改修工事：口座変更の確認と、ユーロからの両替が条件', () => {
    const e = verdict('R-102');
    expect(e.checks.find((c) => c.key === 'payee')!.status).toBe('warn');
    expect(e.checks.find((c) => c.key === 'funds')!.status).toBe('warn');
    expect(e.conditions).toHaveLength(2);
    expect(e.conditions[0]).toContain('折り返し');
    expect(e.funding!.steps[0].from).toBe('EUR');
  });

  it('物流倉庫：代表の決裁上限を超える', () => {
    const e = verdict('R-103');
    expect(e.checks.find((c) => c.key === 'authority')!.status).toBe('ng');
    expect(e.checks.find((c) => c.key === 'policy')!.status).toBe('ok');
    expect(e.alternatives.join('')).toContain('家族会議');
  });

  it('直接出資：非公開資産の上限を超え、減額の案を示す', () => {
    const e = verdict('R-105');
    expect(e.checks.find((c) => c.key === 'policy')!.status).toBe('ng');
    expect(e.impact.privateAfter).toBeGreaterThan(d.policy.privateCap);
    expect(e.alternatives[0]).toBe('出資を$1,400万以下にすれば、方針の範囲に収まります。');
  });

  it('ファンドへの払込みは、非公開資産の合計を増やさない', () => {
    const e = verdict('R-101');
    expect(e.impact.privateAfter).toBe(e.impact.privateBefore);
  });

  it('条件付きで決裁すると、両替が資金繰りに入り、英ポンドの不足が消える', () => {
    const e = verdict('R-102');
    const decisions: Decisions = { 'R-102': { status: 'approved_with_conditions', fundingFlows: e.fundingFlows } };
    const fc = forecast(d, decisions, scenario({ horizonEnd: e.horizonEnd }));
    expect(fc.GBP.shortfall).toBe(0);
    expect(fc.EUR.shortfall).toBe(0);
  });

  it('決裁済みの案件は、ほかの案件の判定に入る', () => {
    const before = verdict('R-105').forecastWith.min.balance;
    const after = verdict('R-105', { 'R-101': { status: 'approved' } }).forecastWith.min.balance;
    expect(before - after).toBeCloseTo(18 * M, 0);
  });
});
