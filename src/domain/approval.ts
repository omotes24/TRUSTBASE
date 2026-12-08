// Q3：案件ごとに、資金・投資方針・権限・支払先・為替の5点を確かめ、判定と根拠を返す。

import { addDays, daysBetween, formatDate } from './dates';
import { forecast, requestFlow, type CurrencyForecast, type Decisions, type Scenario } from './forecast';
import { fundingToFlows, planFunding, type FundingNeed } from './funding';
import { CLASS_NAME, CURRENCY_NAME } from './labels';
import { convert, formatMoney, formatPct, roundDownNice, toJPY } from './money';
import { holdingJPY, PRIVATE_CLASSES, privateExposure, totals } from './portfolio';
import type { ApprovalRequest, AssetClass, Band, CashFlow, Dataset } from './types';

export type CheckKey = 'funds' | 'policy' | 'authority' | 'payee' | 'fx';
export type CheckStatus = 'ok' | 'warn' | 'ng';
export type Verdict = 'ok' | 'conditional' | 'council';

export const CHECK_NAME: Record<CheckKey, string> = {
  funds: '資金',
  policy: '投資方針',
  authority: '権限',
  payee: '支払先',
  fx: '為替',
};

export const VERDICT_NAME: Record<Verdict, string> = {
  ok: '承認してよい',
  conditional: '条件付きで承認できる',
  council: '家族会議が必要',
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
}

export const EVALUATION_HORIZON_DAYS = 90;

export function evaluateRequest(d: Dataset, decisions: Decisions, req: ApprovalRequest, nextCouncil?: string): Evaluation {
  const fx = d.fx;
  const p = d.policy;
  const amountJPY = toJPY(req.amount, req.currency, fx);
  const name = CURRENCY_NAME[req.currency];
  const horizonEnd = addDays(d.asOf, EVALUATION_HORIZON_DAYS);

  // この案件だけを、まだ決めていないものとして足し引きする（決裁済みのほかの案件は含む）
  const others: Decisions = { ...decisions, [req.id]: { status: 'pending' } };
  const base: Scenario = { horizonEnd, includePending: false, conservative: true, callStress: false, inflowDelay: false, extra: [] };
  const without = forecast(d, others, base);
  const withFc = forecast(d, others, { ...base, extra: [requestFlow(req, false)] });
  const fc = withFc[req.currency];

  const checks: Check[] = [];
  const conditions: string[] = [];
  const alternatives: string[] = [];

  // ── 資金 ──
  let funding: FundingNeed | undefined;
  if (fc.shortfall <= 0) {
    checks.push({
      key: 'funds',
      status: 'ok',
      summary: `実行しても、${name}の残高は90日先まで安全水準（${formatMoney(fc.buffer, req.currency)}）を保ちます。`,
      details: [
        fc.min.date === d.asOf
          ? `この先も、今日の残高（${formatMoney(fc.min.balance, req.currency)}）を下回りません。`
          : `最も少なくなるのは${formatDate(fc.min.date)}の${formatMoney(fc.min.balance, req.currency)}です。`,
      ],
    });
  } else {
    funding = planFunding(d, withFc).find((n) => n.currency === req.currency);
    const stepText = funding?.steps.map((s) => stepSentence(s.kind, s.amountTo, s.amountFrom, s.from, s.to, s.executeBy)) ?? [];
    const covered = funding && funding.uncovered <= 0;
    checks.push({
      key: 'funds',
      status: covered ? 'warn' : 'ng',
      summary: `${formatDate(fc.firstBreach!)}に、${name}の残高が安全水準（${formatMoney(fc.buffer, req.currency)}）を下回ります。`,
      details: [
        `手当てをしなければ、最も少ない${formatDate(fc.min.date)}に${formatMoney(fc.min.balance, req.currency)}になります。`,
        covered
          ? `${formatMoney(funding!.needed, req.currency)}を手当てすれば足ります：${stepText.join('、')}。`
          : `手当てをしても${formatMoney(funding?.uncovered ?? fc.shortfall, req.currency)}足りません。`,
      ],
    });
    if (covered) conditions.push(...stepText.map((t) => `${t}。`));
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
          `非公開資産（ファンド・非上場会社・美術品）に未払込みの約束を足した比率は、${formatPct(impact.privateBefore)}から${formatPct(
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
    const cashJPY = d.holdings.filter((h) => h.assetClass === 'cash').reduce((s, h) => s + holdingJPY(h, d), 0);
    const cashAfter = (cashJPY - amountJPY) / total;
    if (cashAfter < p.bands.cash.min) {
      if (policyStatus === 'ok') policyStatus = 'warn';
      policyDetails.push(`現金・預金の比率が${formatPct(cashAfter)}になり、下限（${formatPct(p.bands.cash.min, 0)}）を割ります。`);
    }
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
  const overAuthority = amountJPY > p.authorityLimitJPY;
  checks.push({
    key: 'authority',
    status: overAuthority ? 'ng' : 'ok',
    summary: overAuthority
      ? `円に換えて${formatMoney(amountJPY, 'JPY')}。代表の決裁上限（${formatMoney(p.authorityLimitJPY, 'JPY')}）を超えるため、家族会議の決議が必要です。`
      : `円に換えて${formatMoney(amountJPY, 'JPY')}。代表の決裁上限（${formatMoney(p.authorityLimitJPY, 'JPY')}）の範囲内です。`,
    details: [`起案は${req.requester.name}（${req.requester.role}）、確認は${req.reviewer.name}（${req.reviewer.role}）。決裁は代表が行います。`],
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
    checks.push({
      key: 'fx',
      status: funding.uncovered > 0 ? 'ng' : 'warn',
      summary: fxSteps.length
        ? `${name}が足りない分を、${fxSteps.map((s) => CURRENCY_NAME[s.from]).join('と')}から両替します。`
        : `${name}が足りない分は、両替でなく売却や借り入れで賄います。`,
      details: [`概算のコストは${formatMoney(cost, 'JPY')}です。`],
    });
  }

  // ── 判定 ──
  const status = (k: CheckKey) => checks.find((c) => c.key === k)!.status;
  let verdict: Verdict;
  let headline: string;
  let reason: string;
  if (status('authority') === 'ng' || status('policy') === 'ng' || status('funds') === 'ng') {
    verdict = 'council';
    headline = '代表だけでは決められません';
    const reasons: string[] = [];
    if (status('authority') === 'ng') reasons.push('金額が代表の決裁上限を超えるため、家族会議の決議が必要です。');
    if (status('policy') === 'ng') reasons.push('投資方針の上限を超えるため、家族会議で例外を認めるか、金額を減らす必要があります。');
    if (status('funds') === 'ng') reasons.push('手当てをしても資金が足りません。');
    reason = reasons.join('');
    if (nextCouncil) alternatives.push(`次の家族会議（${formatDate(nextCouncil, { weekday: false })}）に付議する。`);
    if (funding && funding.uncovered <= 0) {
      alternatives.push(`決まった場合の資金は、${conditions.join('').replace(/。$/, '')}ことで賄えます。`);
    }
    conditions.length = 0;
  } else if (checks.some((c) => c.status === 'warn')) {
    verdict = 'conditional';
    headline = '条件を満たせば承認できます';
    reason = 'つぎの条件を満たせば、5つの点に問題はありません。';
  } else {
    verdict = 'ok';
    headline = '承認して問題ありません';
    reason = '資金・投資方針・権限・支払先・為替の5つの点に問題はありません。';
  }

  return {
    request: req,
    amountJPY,
    verdict,
    headline,
    reason,
    checks,
    conditions,
    alternatives,
    funding,
    fundingFlows: funding && funding.uncovered <= 0 ? fundingToFlows(funding, req.id) : [],
    horizonEnd,
    forecastWith: fc,
    forecastWithout: without[req.currency],
    impact,
  };
}

function bandText(b: Band): string {
  return b.min > 0 ? `${(b.min * 100).toFixed(0)}〜${formatPct(b.max, 0)}` : `${formatPct(b.max, 0)}以下`;
}

function stepSentence(kind: string, amountTo: number, amountFrom: number, from: string, to: string, by: string): string {
  const f = from as keyof typeof CURRENCY_NAME;
  const t = to as keyof typeof CURRENCY_NAME;
  if (kind === 'fx') {
    return `${formatDate(by)}までに${CURRENCY_NAME[f]}から${CURRENCY_NAME[t]}へ${formatMoney(amountTo, t)}（約${formatMoney(amountFrom, f)}）を両替する`;
  }
  if (kind === 'bond') return `${formatDate(by)}までに${CURRENCY_NAME[t]}建ての国債を${formatMoney(amountTo, t)}売却する`;
  return `${formatDate(by)}までに融資枠から${formatMoney(amountTo, t)}を借り入れる`;
}
