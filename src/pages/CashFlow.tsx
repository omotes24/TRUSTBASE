import { useState, type FormEvent } from 'react';
import { formatDate, formatTime } from '../domain/dates';
import { forecast, selectFlows } from '../domain/forecast';
import { planFunding } from '../domain/funding';
import { CATEGORY_NAME, CERTAINTY_NAME, CURRENCY_NAME } from '../domain/labels';
import { formatMoney, formatPct, toJPY } from '../domain/money';
import { privateExposure, spendable } from '../domain/portfolio';
import { CURRENCIES, type CashFlow, type Currency } from '../domain/types';
import { LONG_RANGE } from '../data/dataset';
import { href } from '../state/router';
import { horizonEnd, standardScenario, toScenario, useApp, type Horizon } from '../state/store';
import { BalanceChart } from '../ui/charts';
import { Alert, PageHead, Section, Segmented, Toggle, useDisplay } from '../ui/common';

export function CashFlowPage() {
  const { state, data, dispatch } = useApp();
  const disp = useDisplay();
  const ui = state.scenario;
  const scenario = toScenario(data, ui);
  const end = scenario.horizonEnd;
  const fc = forecast(data, state.decisions, scenario);
  const baseline = forecast(data, state.decisions, standardScenario(data, false, ui.horizon));
  const plan = planFunding(data, fc);
  const flows = selectFlows(data, state.decisions, scenario);
  const short = CURRENCIES.filter((c) => fc[c].shortfall > 0);
  const [filter, setFilter] = useState<'all' | Currency>('all');

  const changed = ui.includePending || !ui.conservative || ui.callStress || ui.inflowDelay || ui.extra.length > 0;
  const horizonText = ui.horizon === 'month' ? `来月末（${formatDate(end, { weekday: false })}）` : `90日先（${formatDate(end, { weekday: false })}）`;

  const sp = spendable(data);
  const uncalled = privateExposure(data).uncalledJPY;
  const longRange = LONG_RANGE.map((l) => ({ ...l, jpy: l.kind === 'uncalled' ? uncalled : toJPY(l.amount, l.currency, data.fx) }));
  const allWithin = longRange.every((l) => l.jpy <= sp.withinWeekJPY);
  const pendingCures = data.requests.filter((r) => r.cureOf && flows.some((f) => f.requestId === r.id && f.certainty !== 'confirmed'));

  return (
    <main className="page" id="main" tabIndex={-1}>
      <PageHead
        title="資金繰り"
        answer={
          short.length === 0 ? (
            <>
              {changed ? 'この想定でも、' : ''}
              {horizonText}まで、どの通貨も安全水準を保てます。
            </>
          ) : (
            <>
              {changed ? 'この想定では、' : ''}
              {horizonText}までに、
              <Alert>
                {short
                  .map((c) => `${CURRENCY_NAME[c]}は${fc[c].firstBreach! <= data.asOf ? '今日' : `${formatDate(fc[c].firstBreach!, { weekday: false })}に`}`)
                  .join('、')}
              </Alert>
              安全水準を下回ります。
            </>
          )
        }
      >
        <p className="lede">
          今日動かせるお金から始めて、確定・予定・見込みの入出金を日付順に足し引きしています。
          {pendingCures.length
            ? `銀行への返済（${pendingCures.map((r) => r.id).join('、')}）は、決裁の前でも必ず出ていくお金として数えています。`
            : ''}
          下の想定を切り替えると、すべての図と表が同じ条件で計算し直されます。
          {short.length > 0 && plan.every((n) => n.uncovered <= 0) ? '足りない分は、下の手当て案で賄えます。' : ''}
        </p>
      </PageHead>

      <div className="controls" role="group" aria-label="想定">
        <Segmented<Horizon>
          label="期間"
          value={ui.horizon}
          onChange={(h) => dispatch({ type: 'scenario', patch: { horizon: h } })}
          options={[
            { value: 'month', label: '来月末まで' },
            { value: 'd90', label: '90日先まで' },
          ]}
        />
        <Toggle checked={ui.includePending} onChange={(v) => dispatch({ type: 'scenario', patch: { includePending: v } })}>
          承認待ちの案件も実行する
        </Toggle>
        <Toggle checked={ui.conservative} onChange={(v) => dispatch({ type: 'scenario', patch: { conservative: v } })}>
          見込みの入金は数えない
        </Toggle>
        <Toggle checked={ui.callStress} onChange={(v) => dispatch({ type: 'scenario', patch: { callStress: v } })}>
          ファンドの払込請求が前倒しで来る
        </Toggle>
        <Toggle checked={ui.inflowDelay} onChange={(v) => dispatch({ type: 'scenario', patch: { inflowDelay: v } })}>
          入金が2週間遅れる
        </Toggle>
        {changed ? (
          <button
            type="button"
            className="btn btn--quiet"
            onClick={() => dispatch({ type: 'scenario', patch: { includePending: false, conservative: true, callStress: false, inflowDelay: false, extra: [] } })}
          >
            想定を元に戻す
          </button>
        ) : null}
      </div>

      <Simulator />

      <Section
        title="通貨ごとの残高"
        note={changed ? '灰色の線は、想定を入れる前（予定どおり）の残高です。' : '今日の残高から始まる、予定どおりの残高です。'}
      >
        <div className="charts">
          {CURRENCIES.map((c) => (
            <figure key={c} className="chartcard">
              <figcaption className="chartcard__head">
                <span className="chartcard__name">{CURRENCY_NAME[c]}</span>
                <span className="muted num">
                  今日 {formatMoney(fc[c].start, c)}　{ui.horizon === 'month' ? '来月末' : '90日先'} {formatMoney(fc[c].end, c)}
                </span>
                {fc[c].shortfall > 0 ? (
                  <span className="is-alert">{fc[c].firstBreach! <= data.asOf ? '今日' : `${formatDate(fc[c].firstBreach!, { weekday: false })}に`}下回る</span>
                ) : null}
              </figcaption>
              <BalanceChart fc={fc[c]} baseline={changed ? baseline[c] : undefined} start={data.asOf} end={end} height={190} title={`${CURRENCY_NAME[c]}の残高`} />
            </figure>
          ))}
        </div>
      </Section>

      {plan.length > 0 ? (
        <Section
          title="足りない分の手当て案"
          note={`使っていない他の通貨の現金から先に回し、運用中の資産はなるべく崩しません。両替は、下回る日の2営業日前までに行います。今日のうちに要る分は、当日決済の両替（東京${formatTime(
            data.scene.fxCutoff.tokyo,
          )}まで）で賄います。`}
        >
          <div className="scroll-x">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">足りない通貨</th>
                  <th scope="col" className="r">
                    必要な額
                  </th>
                  <th scope="col">手当て</th>
                  <th scope="col">期限</th>
                  <th scope="col" className="r">
                    概算コスト
                  </th>
                </tr>
              </thead>
              <tbody>
                {plan.map((n) =>
                  (n.steps.length ? n.steps : [null]).map((s, i) => (
                    <tr key={`${n.currency}-${i}`}>
                      {i === 0 ? (
                        <th scope="row" rowSpan={Math.max(1, n.steps.length)}>
                          {CURRENCY_NAME[n.currency]}
                          <span className="cellnote">{n.breachDate <= data.asOf ? '今日' : formatDate(n.breachDate, { weekday: false })}に下回る</span>
                        </th>
                      ) : null}
                      {i === 0 ? (
                        <td className="r num" rowSpan={Math.max(1, n.steps.length)}>
                          {formatMoney(n.needed, n.currency)}
                        </td>
                      ) : null}
                      <td>
                        {s ? (
                          <>
                            {s.label}　<span className="num">{formatMoney(s.amountTo, s.to)}</span>
                            {s.kind === 'fx' ? <span className="muted">（約{formatMoney(s.amountFrom, s.from)}）</span> : null}
                          </>
                        ) : (
                          <Alert>手当てが見つかりません</Alert>
                        )}
                      </td>
                      <td className={s?.sameDay ? 'is-alert nowrap' : 'nowrap'}>
                        {s ? (s.sameDay && s.cutoff ? `今日${formatTime(s.cutoff.tokyo)}（東京）` : formatDate(s.executeBy)) : ''}
                      </td>
                      <td className="r num">{s ? disp.jpy(s.costJPY) : ''}</td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
          {plan.some((n) => n.uncovered > 0) ? (
            <p className="is-alert">
              手当てをしても足りない通貨があります：
              {plan
                .filter((n) => n.uncovered > 0)
                .map((n) => `${CURRENCY_NAME[n.currency]} ${formatMoney(n.uncovered, n.currency)}`)
                .join('、')}
              。
            </p>
          ) : null}
          {ui.includePending ? (
            <p className="muted">
              承認待ちの案件ごとの条件は、<a href={href('approvals')}>承認</a>の画面で確かめられます。
            </p>
          ) : null}
        </Section>
      ) : null}

      <Section title="入出金の一覧" note={`${flows.length}件。保守的に見るときは、見込みの入金を数えていません。`}>
        <Segmented<'all' | Currency>
          label="通貨"
          value={filter}
          onChange={setFilter}
          options={[{ value: 'all', label: 'すべて' }, ...CURRENCIES.map((c) => ({ value: c, label: CURRENCY_NAME[c] }))]}
        />
        <div className="scroll-x">
          <table className="tbl tbl--rows">
            <thead>
              <tr>
                <th scope="col">日付</th>
                <th scope="col">内容</th>
                <th scope="col">区分</th>
                <th scope="col" className="r">
                  金額
                </th>
                <th scope="col" className="r">
                  {CURRENCY_NAME[disp.currency]}に換えると
                </th>
                <th scope="col">確度</th>
              </tr>
            </thead>
            <tbody>
              {flows
                .filter((f) => filter === 'all' || f.currency === filter)
                .map((f) => (
                  <tr key={f.id}>
                    <td className="nowrap">{formatDate(f.date)}</td>
                    <th scope="row">
                      {f.label}
                      {f.requestId && f.category !== 'fx' ? (
                        <a className="cellnote" href={href('approvals', f.requestId)}>
                          {f.requestId}
                        </a>
                      ) : null}
                    </th>
                    <td className="muted">{CATEGORY_NAME[f.category]}</td>
                    <td className={`r num${f.amount < 0 ? '' : ' navy'}`}>{formatMoney(f.amount, f.currency, { signed: true })}</td>
                    <td className="r num muted">{disp.local(f.amount, f.currency, { signed: true })}</td>
                    <td className="muted">{f.hypothetical ? '想定' : f.requestId && f.category !== 'fx' ? (f.certainty === 'confirmed' ? '決裁済み' : '承認待ち') : CERTAINTY_NAME[f.certainty]}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="90日より先の、大きな支払いへの備え"
        note={`1週間以内に用意できるお金は約${disp.jpy(sp.withinWeekJPY)}です。${allWithin ? 'どれも、その範囲で賄える規模です。' : 'その範囲を超えるものがあります。'}`}
      >
        <div className="scroll-x">
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">支払い</th>
                <th scope="col">時期</th>
                <th scope="col" className="r">
                  金額
                </th>
                <th scope="col" className="r">
                  1週間以内に用意できるお金に対して
                </th>
              </tr>
            </thead>
            <tbody>
              {longRange.map((l) => (
                <tr key={l.label}>
                  <th scope="row">{l.label}</th>
                  <td>{l.when}</td>
                  <td className="r num">
                    {l.kind === 'uncalled' || l.currency === disp.currency ? disp.jpy(l.jpy) : formatMoney(l.amount, l.currency)}
                    {l.kind !== 'uncalled' && l.currency !== disp.currency ? <span className="cellnote">{disp.jpy(l.jpy)}</span> : null}
                  </td>
                  <td className={`r num${l.jpy > sp.withinWeekJPY ? ' is-alert' : ''}`}>{formatPct(l.jpy / sp.withinWeekJPY)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </main>
  );
}

/** この投資をしたら？ 金額・通貨・日付を入れて、試算に足す */
function Simulator() {
  const { state, data, dispatch } = useApp();
  const [amountMan, setAmountMan] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [date, setDate] = useState('2027-01-15');
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const maxDate = horizonEnd(data, state.scenario.horizon);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const man = Number(amountMan.replace(/[,，\s]/g, ''));
    if (!Number.isFinite(man) || man <= 0) {
      setError('金額を、万の単位の数字で入れてください（1億なら 10000）。');
      return;
    }
    if (!date || date <= data.asOf || date > maxDate) {
      setError(`日付は${formatDate(data.asOf, { weekday: false })}より後、${formatDate(maxDate, { weekday: false })}までで入れてください。`);
      return;
    }
    setError('');
    const flow: CashFlow = {
      id: `SIM-${Date.now()}`,
      date,
      currency,
      amount: -man * 10_000,
      label: `試算：${label.trim() || '新しい投資'}`,
      category: 'investment',
      certainty: 'scheduled',
      holder: 'office_jp',
      hypothetical: true,
    };
    dispatch({ type: 'addExtra', flow });
    setAmountMan('');
    setLabel('');
  };

  return (
    <section className="sim" aria-labelledby="sim-title">
      <h2 className="section__title" id="sim-title">
        この投資をしたら？
      </h2>
      <form className="sim__form" onSubmit={submit} noValidate>
        <label className="field">
          <span className="field__label">内容</span>
          <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="例：AIスタートアップへの出資" />
        </label>
        <label className="field field--amount">
          <span className="field__label">金額（万）</span>
          <input type="text" inputMode="numeric" value={amountMan} onChange={(e) => setAmountMan(e.target.value)} placeholder="例：3000" />
        </label>
        <label className="field">
          <span className="field__label">通貨</span>
          <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {CURRENCY_NAME[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field__label">支払日</span>
          <input type="date" value={date} min={data.asOf} max={maxDate} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button type="submit" className="btn btn--primary">
          試算に足す
        </button>
      </form>
      {error ? (
        <p className="is-alert" role="alert">
          {error}
        </p>
      ) : null}
      {state.scenario.extra.length > 0 ? (
        <ul className="sim__list">
          {state.scenario.extra.map((f) => (
            <li key={f.id}>
              <span>
                {formatDate(f.date)}　{f.label.replace('試算：', '')}　<span className="num">{formatMoney(-f.amount, f.currency)}</span>
              </span>
              <button type="button" className="btn btn--quiet" onClick={() => dispatch({ type: 'removeExtra', id: f.id })}>
                外す
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
