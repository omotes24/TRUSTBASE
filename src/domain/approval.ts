// 承認の判定：案件ごとに、資金・担保・投資方針・権限・支払先・為替の6点を確かめ、判定と根拠を返す。

import { addDays, daysBetween, formatDate, formatTime } from './dates';
import {
  forecast,
  isOpen,
  requestFlow,
  statusOf,
  type CurrencyForecast,
  type Decisions,
  type Scenario,
} from './forecast';
import { fundingToFlows, planFunding, type FundingNeed, type FundingStep } from './funding';
import { CLASS_NAME, CURRENCY_NAME } from './labels';
import { convert, formatMoney, formatPct, formatPrice, roundDownNice, toJPY } from './money';
import { holdingJPY, PRIVATE_CLASSES, privateExposure, totals } from './portfolio';
import { cashSources, cureNeed, cureOptions, cureRequests, loanState, primaryLoan, type LtvStatus } from './collateral';
import type { ApprovalRequest, AssetClass, Band, CashFlow, Currency, Dataset, SecuredLoan } from './types';

export type CheckKey = 'funds' | 'collateral' | 'policy' | 'authority' | 'payee' | 'fx';
export type CheckStatus = 'ok' | 'warn' | 'ng';
export type Verdict = 'ok' | 'conditional' | 'council';

export const CHECK_NAME: Record<CheckKey, string> = {
  funds: '資金',
  collateral: '担保',
  policy: '投資方針',
  authority: '権限',
  payee: '支払先',
  fx: '為替',
};

export const CHECK_ORDER: readonly CheckKey[] = ['funds', 'collateral', 'policy', 'authority', 'payee', 'fx'];

export const VERDICT_NAME: Record<Verdict, string> = {
  ok: '承認してよい',
  conditional: '条件付きで承認できる',
  council: '投資委員会が必要',
};

export interface Check {
  key: CheckKey;
  status: CheckStatus;
  summary: string;
  details: string[];
}

export interface PolicyImpact {
  assetClass?: AssetClass;
  classBefore?: number;
  classAfter?: number;
  band?: Band;
  privateBefore: number;
  privateAfter: number;
  privateCap: number;
  budgetLeftAfter?: number;
}

export interface CollateralImpact {
  loan: SecuredLoan;
  before: number;
  after: number;
  statusBefore: LtvStatus;
  statusAfter: LtvStatus;
  /** 追加担保の要求に回せる現金（借入の通貨。この案件の前と後） */
  cashBefore: number;
  cashAfter: number;
}

export interface Evaluation {
  request: ApprovalRequest;
  amountJPY: number;
  verdict: Verdict;
  headline: string;
  reason: string;
  checks: Check[];
  conditions: string[];
  alternatives: string[];
  funding?: FundingNeed;
  /** 条件付きで決裁したときに資金繰りへ入れる両替など */
  fundingFlows: CashFlow[];
  horizonEnd: string;
  forecastWith: CurrencyForecast;
  forecastWithout: CurrencyForecast;
  impact: PolicyImpact;
  collateral?: CollateralImpact;
  /** 実行する前提で数えた、まだ決裁していない返済 */
  assumedCures: ApprovalRequest[];
}

export const EVALUATION_HORIZON_DAYS = 90;

/**
 * まだ決裁していない銀行への返済を、手当ての両替とあわせて実行する前提にする。
 * 返済は払わなければ担保の株が売られるので、ほかの案件はその上で判断する。
 */
export function assumeCures(d: Dataset, decisions: Decisions): { decisions: Decisions; assumed: ApprovalRequest[] } {
  let out = decisions;
  const assumed: ApprovalRequest[] = [];
  for (const r of d.requests) {
    if (!r.cureOf || !isOpen(statusOf(decisions, r.id))) continue;
    const ev = evaluateRequest(d, decisions, r);
    out = { ...out, [r.id]: { status: 'approved_with_conditions', fundingFlows: ev.fundingFlows, assumed: true } };
    assumed.push(r);
  }
  return { decisions: out, assumed };
}

export function evaluateRequest(d: Dataset, decisions: Decisions, req: ApprovalRequest, nextCommittee?: string): Evaluation {
  const fx = d.fx;
  const p = d.policy;
  const body = p.escalationBody;
  const amountJPY = toJPY(req.amount, req.currency, fx);
  const name = CURRENCY_NAME[req.currency];
  const horizonEnd = addDays(d.asOf, EVALUATION_HORIZON_DAYS);

  // 返済でない案件は、まだ決裁していない返済を実行する前提で数える
  const assumption = req.cureOf ? { decisions, assumed: [] as ApprovalRequest[] } : assumeCures(d, decisions);
  const base: Scenario = {
    horizonEnd,
    includePending: false,
    conservative: true,
    callStress: false,
    inflowDelay: false,
    extra: [],
    excludeRequests: [req.id],
  };
  const without = forecast(d, assumption.decisions, base);
  const withFc = forecast(d, assumption.decisions, { ...base, extra: [requestFlow(req, false)] });
  const fc = withFc[req.currency];

  const checks: Check[] = [];
  const conditions: string[] = [];
  const alternatives: string[] = [];
  const assumedNote = assumption.assumed.map(
    (r) => `銀行への返済（${r.id}、${formatMoney(r.amount, r.currency)}）と、その手当ての両替を実行する前提で数えています。`,
  );

  // ── 資金 ──
  let funding: FundingNeed | undefined;
  if (fc.shortfall <= 0) {
    checks.push({
      key: 'funds',
      status: 'ok',
      summary: `実行しても、${name}の残高は90日先まで安全水準（${formatMoney(fc.buffer, req.currency)}）を保ちます。`,
      details: [
        fc.min.date === d.asOf
          ? `最も少なくなるのは今日で、${formatMoney(fc.min.balance, req.currency)}です。`
          : `最も少なくなるのは${formatDate(fc.min.date)}の${formatMoney(fc.min.balance, req.currency)}です。`,
        ...assumedNote,
      ],
    });
  } else {
    funding = planFunding(d, withFc).find((n) => n.currency === req.currency);
    const stepText = funding?.steps.map((s) => stepSentence(s)) ?? [];
    const covered = funding !== undefined && funding.uncovered <= 0;
    const when = fc.firstBreach === d.asOf ? '今日のうちに' : `${formatDate(fc.firstBreach!)}に`;
    checks.push({
      key: 'funds',
      status: covered ? 'warn' : 'ng',
      summary: `${when}、${name}の残高が安全水準（${formatMoney(fc.buffer, req.currency)}）を下回ります。`,
      details: [
        `手当てをしなければ、最も少ない${formatDate(fc.min.date)}に${formatMoney(fc.min.balance, req.currency)}になります。`,
        covered
          ? `${formatMoney(funding!.needed, req.currency)}を手当てすれば足ります。${stepText.join('。')}。`
          : `手当てをしても${formatMoney(funding?.uncovered ?? fc.shortfall, req.currency)}足りません。`,
        ...assumedNote,
      ],
    });
    if (covered) conditions.push(...stepText.map((t) => `${t}。`));
  }

  // ── 担保 ──
  const loan = primaryLoan(d);
  let collateral: CollateralImpact | undefined;
  if (loan) {
    const now = loanState(d, decisions, loan);
    const isCure = req.cureOf === loan.id;
    const after = loanState(d, decisions, loan, { extraRepay: isCure ? convert(req.amount, req.currency, loan.currency, fx) : 0 });
    // 追加担保の要求に、締め切りまでに回せる現金（この案件を払う前と後）
    const sameDayCash = (extra: CashFlow[]) =>
      cashSources(d, decisions, loan, extra)
        .filter((s) => s.sameDay)
        .reduce((s, x) => s + x.inLoan, 0);
    const cashBefore = sameDayCash([]);
    const cashAfter = isCure ? cashBefore : sameDayCash([requestFlow(req, false)]);
    collateral = {
      loan,
      before: now.ltv,
      after: after.ltv,
      statusBefore: now.status,
      statusAfter: after.status,
      cashBefore,
      cashAfter,
    };
    const limits = `基準${formatPct(loan.callLtv, 0)}、目標${formatPct(loan.targetLtv, 0)}`;

    if (isCure) {
      const reached = after.ltv <= loan.targetLtv + 5e-4;
      checks.push({
        key: 'collateral',
        status: reached ? 'ok' : after.status === 'ok' ? 'warn' : 'ng',
        summary: `返すと、担保の比率は${formatPct(now.ltv)}から${formatPct(after.ltv)}に戻ります（${limits}）。`,
        details: [
          `株価が${formatPrice(after.callPrice, d.stock.currency)}（今日から${formatPct(after.dropToCall)}下）を割るまでは、次の要求は来ません。`,
          `強制売却の基準（${formatPct(loan.saleLtv, 0)}）に届く株価は、${formatPrice(now.salePrice, d.stock.currency)}から${formatPrice(after.salePrice, d.stock.currency)}に下がります。`,
        ],
      });
      const pledge = now.status !== 'ok' ? cureOptions(d, loan).pledge : undefined;
      if (pledge) {
        alternatives.push(
          `返す代わりに、米国債を時価${formatMoney(cureNeed(now).treasuryValue, loan.currency)}分、担保に足す。現金を使わず、強制売却になる株価は${formatPrice(
            pledge.salePrice,
            d.stock.currency,
          )}まで下がります（米国債はその分、担保に縛られます）。`,
        );
      }
    } else if (now.status !== 'ok' && req.kind === 'investment') {
      const cures = cureRequests(d, loan.id).filter((r) => isOpen(statusOf(decisions, r.id)));
      checks.push({
        key: 'collateral',
        status: 'ng',
        summary: `担保の比率が${formatPct(now.ltv)}で、銀行の基準（${formatPct(loan.callLtv, 0)}）を超えています。比率を戻すまで、新しい投資は${body}で決めます。`,
        details: cures.map(
          (r) => `先に銀行への返済（${r.id}）を決裁すれば、比率は目標の${formatPct(loan.targetLtv, 0)}に戻り、この投資を本人の決裁で進められます。`,
        ),
      });
      for (const r of cures) alternatives.push(`先に銀行への返済（${r.id}）を決裁する。比率が戻れば、この投資は本人が決められます。`);
    } else {
      const shrink =
        cashAfter < cashBefore - 1
          ? `払うと、追加担保の要求に締め切りまでに回せる現金が、${formatMoney(cashBefore, loan.currency)}から${formatMoney(cashAfter, loan.currency)}に減ります。`
          : `この支払いは、追加担保の要求に回せる現金を減らしません。`;
      checks.push({
        key: 'collateral',
        status: 'ok',
        summary:
          now.status === 'ok'
            ? `担保の比率は${formatPct(now.ltv)}で、銀行の基準（${formatPct(loan.callLtv, 0)}）を下回っています。`
            : `担保の比率は${formatPct(now.ltv)}で基準を超えていますが、投資ではない支払いなので止めません。`,
        details: [shrink],
      });
    }
  }

  // ── 投資方針 ──
  const total = totals(d).assetsJPY;
  const priv = privateExposure(d);
  const impact: PolicyImpact = {
    privateBefore: priv.share,
    privateAfter: priv.share,
    privateCap: p.privateCap,
  };
  const policyDetails: string[] = [];
  let policyStatus: CheckStatus = 'ok';
  let policySummary = '';
  const cashJPY = d.holdings.filter((h) => h.assetClass === 'cash').reduce((s, h) => s + holdingJPY(h, d), 0);

  if (req.kind === 'investment' || req.assetClass) {
    const cls = req.assetClass!;
    const classJPY = d.holdings.filter((h) => h.assetClass === cls).reduce((s, h) => s + holdingJPY(h, d), 0);
    const band = p.bands[cls];
    impact.assetClass = cls;
    impact.band = band;
    impact.classBefore = classJPY / total;
    impact.classAfter = (classJPY + amountJPY) / total;
    const inBand = impact.classAfter <= band.max + 1e-9;
    policySummary = `${CLASS_NAME[cls]}の比率は${formatPct(impact.classBefore)}から${formatPct(impact.classAfter)}へ。${
      inBand ? `方針の範囲（${bandText(band)}）に収まります。` : `方針の上限（${formatPct(band.max, 0)}）を超えます。`
    }`;
    if (!inBand) policyStatus = 'ng';

    if (PRIVATE_CLASSES.includes(cls)) {
      if (req.fromCommitment) {
        policyDetails.push('すでに約束した出資（未払込み）からの払込みなので、非公開資産の合計（未払込みを含む）は増えません。');
      } else {
        impact.privateAfter = (priv.totalJPY + amountJPY) / total;
        const over = impact.privateAfter > p.privateCap + 1e-9;
        policyDetails.push(
          `非公開資産（ファンド・非上場会社・美術品など）に未払込みの約束を足した比率は、${formatPct(impact.privateBefore)}から${formatPct(
            impact.privateAfter,
          )}へ。上限は${formatPct(p.privateCap, 0)}です。`,
        );
        if (over) {
          policyStatus = 'ng';
          policySummary = `非公開資産の比率（未払込みの約束を含む）が${formatPct(impact.privateAfter)}になり、方針の上限${formatPct(p.privateCap, 0)}を超えます。`;
          const headroomJPY = p.privateCap * total - priv.totalJPY;
          if (headroomJPY > 0) {
            const maxAmount = roundDownNice(convert(headroomJPY, 'JPY', req.currency, fx));
            alternatives.push(`出資を${formatMoney(maxAmount, req.currency)}以下にすれば、方針の範囲に収まります。`);
          }
        }
      }
    }
    // 現金で払うので、現金・預金の比率が下限を割らないか
    const cashAfter = (cashJPY - amountJPY) / total;
    if (cashAfter < p.bands.cash.min) {
      if (policyStatus === 'ok') policyStatus = 'warn';
      policyDetails.push(`現金・預金の比率が${formatPct(cashAfter)}になり、下限（${formatPct(p.bands.cash.min, 0)}）を割ります。`);
    }
  } else if (req.cureOf) {
    // 借入を返すと、資産も借入も同じだけ減る
    const before = cashJPY / total;
    const after = (cashJPY - amountJPY) / (total - amountJPY);
    const below = after < p.bands.cash.min;
    policyStatus = below ? 'warn' : 'ok';
    policySummary = `借入を返す支払いなので、純資産は変わりません。現金・預金の比率は${formatPct(before)}から${formatPct(after)}になり、${
      below ? `下限（${formatPct(p.bands.cash.min, 0)}）を割ります。` : `下限（${formatPct(p.bands.cash.min, 0)}）を上回ります。`
    }`;
  } else if (req.budget) {
    const left = req.budget.total - req.budget.usedBefore - req.amount;
    impact.budgetLeftAfter = left;
    if (left >= 0) {
      policySummary = `${req.budget.label}（${formatMoney(req.budget.total, req.currency)}）の範囲内です。支払い後の残りは${formatMoney(left, req.currency)}。`;
    } else {
      policyStatus = 'ng';
      policySummary = `${req.budget.label}（${formatMoney(req.budget.total, req.currency)}）を${formatMoney(-left, req.currency)}超えます。`;
    }
  } else {
    policySummary = '資産の配分に関わらない支払いです。';
  }
  checks.push({ key: 'policy', status: policyStatus, summary: policySummary, details: policyDetails });

  // ── 権限 ──
  const limitApplies = p.authorityAppliesTo === 'all' || req.kind === 'investment';
  const overAuthority = limitApplies && amountJPY > p.authorityLimitJPY;
  const people = `起案は${req.requester.name}（${req.requester.role}）、確認は${req.reviewer.name}（${req.reviewer.role}）。`;
  checks.push({
    key: 'authority',
    status: overAuthority ? 'ng' : 'ok',
    summary: !limitApplies
      ? `円に換えて${formatMoney(amountJPY, 'JPY')}。支払いには金額の上限がなく、本人が決裁します。`
      : overAuthority
        ? `円に換えて${formatMoney(amountJPY, 'JPY')}。本人が決められる投資の上限（${formatMoney(p.authorityLimitJPY, 'JPY')}）を超えるため、${body}の決議が必要です。`
        : `円に換えて${formatMoney(amountJPY, 'JPY')}。本人が決められる投資の上限（${formatMoney(p.authorityLimitJPY, 'JPY')}）の範囲内です。`,
    details: [`${people}銀行での送金は、本人とCFOの二人の承認で実行します。`],
  });

  // ── 支払先 ──
  const pay = req.payee;
  const changedRecently = pay.changedOn !== undefined && daysBetween(pay.changedOn, d.asOf) <= p.payeeChangeDays;
  if (changedRecently && !pay.callbackDone) {
    checks.push({
      key: 'payee',
      status: 'warn',
      summary: `支払先の口座が${formatDate(pay.changedOn!)}に${pay.changedVia ?? '連絡'}で変更されています。`,
      details: [
        'なりすましで送金させる手口と同じ形です。登録済みの電話番号へ折り返して確かめるまで、送金しません。',
        `${pay.history}。`,
      ],
    });
    conditions.unshift('支払先の口座変更を、登録済みの電話番号への折り返しで確かめる。');
  } else if (pay.firstTime && !pay.callbackDone) {
    checks.push({
      key: 'payee',
      status: 'warn',
      summary: '初めての支払先です。口座を確かめていません。',
      details: ['支払先へ、別の経路（登録済みの電話番号など）で口座を確かめるまで送金しません。'],
    });
    conditions.unshift('初めての支払先の口座を、別の経路で確かめる。');
  } else {
    checks.push({
      key: 'payee',
      status: 'ok',
      summary: `${pay.name}。${pay.bank}の口座（${pay.account}）。`,
      details: [`${pay.history}。`],
    });
  }

  // ── 為替 ──
  if (!funding) {
    checks.push({ key: 'fx', status: 'ok', summary: `${name}の手持ちで払えます。両替は要りません。`, details: [] });
  } else {
    const fxSteps = funding.steps.filter((s) => s.kind === 'fx');
    const cost = funding.steps.reduce((s, x) => s + x.costJPY, 0);
    const sameDay = fxSteps.find((s) => s.sameDay);
    checks.push({
      key: 'fx',
      status: funding.uncovered > 0 ? 'ng' : 'warn',
      summary: fxSteps.length
        ? `${name}が足りない分を、${fxSteps.map((s) => CURRENCY_NAME[s.from]).join('と')}から両替します。`
        : `${name}が足りない分は、両替でなく売却や借り入れで賄います。`,
      details: [
        ...(sameDay?.cutoff
          ? [
              `今日のうちに${name}で届けるため、当日決済の両替にします。締め切りは東京${formatTime(sameDay.cutoff.tokyo)}（ニューヨーク${formatTime(
                sameDay.cutoff.ny,
              )}）です。シンガポールドルは決済が翌営業日なので使いません。`,
            ]
          : []),
        `概算のコストは${formatMoney(cost, 'JPY')}です。`,
      ],
    });
  }

  // ── 判定 ──
  const ordered = CHECK_ORDER.map((k) => checks.find((c) => c.key === k)).filter((c): c is Check => c !== undefined);
  const status = (k: CheckKey) => ordered.find((c) => c.key === k)?.status ?? 'ok';
  let verdict: Verdict;
  let headline: string;
  let reason: string;
  if (['authority', 'policy', 'funds', 'collateral'].some((k) => status(k as CheckKey) === 'ng')) {
    verdict = 'council';
    headline = '本人だけでは決められません';
    const reasons: string[] = [];
    if (status('collateral') === 'ng') reasons.push(`担保の比率が銀行の基準を超えている間は、新しい投資を${body}で決めます。`);
    if (status('authority') === 'ng') reasons.push(`金額が、本人が決められる投資の上限を超えるため、${body}の決議が必要です。`);
    if (status('policy') === 'ng') reasons.push(`投資方針の上限を超えるため、${body}で例外を認めるか、金額を減らす必要があります。`);
    if (status('funds') === 'ng') reasons.push('手当てをしても資金が足りません。');
    reason = reasons.join('');
    if (nextCommittee) alternatives.push(`次の${body}（${formatDate(nextCommittee, { weekday: false })}）に付議する。`);
    if (funding && funding.uncovered <= 0) {
      alternatives.push(`決まった場合の資金は、${conditions.join('').replace(/。$/, '')}ことで賄えます。`);
    }
    conditions.length = 0;
  } else if (ordered.some((c) => c.status === 'warn')) {
    verdict = 'conditional';
    headline = '条件を満たせば承認できます';
    reason = `つぎの条件を満たせば、${ordered.length}つの点に問題はありません。`;
  } else {
    verdict = 'ok';
    headline = '承認して問題ありません';
    reason = `${ordered.map((c) => CHECK_NAME[c.key]).join('・')}の${ordered.length}つの点に問題はありません。`;
  }

  return {
    request: req,
    amountJPY,
    verdict,
    headline,
    reason,
    checks: ordered,
    conditions,
    alternatives,
    funding,
    fundingFlows: funding && funding.uncovered <= 0 ? fundingToFlows(funding, req.id) : [],
    horizonEnd,
    forecastWith: fc,
    forecastWithout: without[req.currency],
    impact,
    collateral,
    assumedCures: assumption.assumed,
  };
}

function bandText(b: Band): string {
  return b.min > 0 ? `${(b.min * 100).toFixed(0)}〜${formatPct(b.max, 0)}` : `${formatPct(b.max, 0)}以下`;
}

/** 手当ての1手を、指示の文にする */
export function stepSentence(s: FundingStep): string {
  const t = s.to as Currency;
  const f = s.from as Currency;
  const by = s.sameDay && s.cutoff ? `今日${formatTime(s.cutoff.tokyo)}（東京）までに` : `${formatDate(s.executeBy)}までに`;
  if (s.kind === 'fx') {
    const how = s.sameDay ? 'を当日決済で両替する' : 'を両替する';
    return `${by}${CURRENCY_NAME[f]}から${CURRENCY_NAME[t]}へ${formatMoney(s.amountTo, t)}（約${formatMoney(s.amountFrom, f)}）${how}`;
  }
  if (s.kind === 'bond') return `${by}${CURRENCY_NAME[t]}建ての国債を${formatMoney(s.amountTo, t)}売却する`;
  return `${by}融資枠から${formatMoney(s.amountTo, t)}を借り入れる`;
}
