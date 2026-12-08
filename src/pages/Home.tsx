import { cureNeed, cureOptions, cureRequests, defenseLadder, loanState, postureOf, primaryLoan } from '../domain/collateral';
import { endOfNextMonth, formatDate, formatDateTimeW, formatDuration, formatTime, minutesBetween } from '../domain/dates';
import { forecast, isApproved, isOpen, statusOf } from '../domain/forecast';
import { planFunding } from '../domain/funding';
import { CURRENCY_NAME } from '../domain/labels';
import { formatMoney, formatPct, formatPrice, toJPY } from '../domain/money';
import { spendable, totals } from '../domain/portfolio';
import { CURRENCIES, type Currency } from '../domain/types';
import { href } from '../state/router';
import { openRequests, standardScenario, useApp } from '../state/store';
import { LtvGauge, Sparkline, type GaugeMark } from '../ui/charts';
import { Alert, QA, useDisplay, Verdict } from '../ui/common';

function joinJa(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join('、')}と${items[items.length - 1]}`;
}

/** 「英ポンドは12月31日に、シンガポールドルは1月15日に」 */
function whenEach(items: { currency: Currency; date: string }[], today: string): string {
  return items
    .map((i) => `${CURRENCY_NAME[i.currency]}は${i.date === today ? '今日' : formatDate(i.date, { weekday: false })}に`)
    .join('、');
}

export function Home() {
  const { state, data, evaluations, planned } = useApp();
  const disp = useDisplay();
  const t = totals(data);
  const sp = spendable(data);
  const end = endOfNextMonth(data.asOf);
  const loan = primaryLoan(data);

  // ── Q1：担保 ──
  const st = loan ? loanState(data, state.decisions, loan) : undefined;
  const need = st ? cureNeed(st) : undefined;
  const cure = loan ? cureRequests(data, loan.id)[0] : undefined;
  const cureStatus = cure ? statusOf(state.decisions, cure.id) : undefined;
  const cureEval = cure ? evaluations.get(cure.id) : undefined;
  const cureOpen = cureStatus !== undefined && isOpen(cureStatus);
  const cureDone = cureStatus !== undefined && isApproved(cureStatus);
  const afterCure = loan && cure && cureOpen ? loanState(data, state.decisions, loan, { extraRepay: cure.amount }) : undefined;
  const deadline = loan?.call?.deadline;
  /** 決裁がひとつもないときの比率（返す前） */
  const unpaid = loan ? loanState(data, {}, loan) : undefined;
  const marks: GaugeMark[] = !st
    ? []
    : afterCure
      ? [
          { value: st.ltv, label: `今日 ${formatPct(st.ltv)}`, tone: 'now' },
          { value: afterCure.ltv, label: `返したあと ${formatPct(afterCure.ltv)}`, tone: 'after' },
        ]
      : cureDone && unpaid
        ? [
            { value: unpaid.ltv, label: `返す前 ${formatPct(unpaid.ltv)}`, tone: 'before' },
            { value: st.ltv, label: `返したあと ${formatPct(st.ltv)}`, tone: 'now' },
          ]
        : [{ value: st.ltv, label: `今日 ${formatPct(st.ltv)}`, tone: 'now' }];
  const change = data.stock.close / data.stock.prevClose - 1;

  // ── Q2：自社株を売らずに ──
  const ladder = loan ? defenseLadder(data, state.decisions, loan) : [];
  const options = loan && cure ? cureOptions(data, loan) : undefined;
  // 今日の要求に応じたあと（決裁済みならその状態、まだなら返済の案件どおりに返したとみなす）
  const settled = loan && st ? (cureOpen && options ? options.repay : postureOf(loan, st.price, st.balance)) : undefined;
  const settledWithTreasury =
    loan && st && settled && options ? postureOf(loan, st.price, settled.balance, options.treasuryLending) : undefined;
  // 強制売却の水準に届くまでに来る要求には、手元の手段で応じきれるか
  const canMeetCalls = settled !== undefined && ladder.length > 0 && ladder[ladder.length - 1].price <= settled.salePrice + 1e-9;
  const fundSteps = cureEval?.funding?.steps ?? [];
  const sameDay = fundSteps.find((s) => s.sameDay && s.cutoff);
  const covered = cureEval ? cureEval.checks.find((c) => c.key === 'funds')?.status !== 'ng' : true;
  const base = forecast(data, planned, standardScenario(data, false));
  const withPending = forecast(data, planned, standardScenario(data, true));
  const others = openRequests(data, state.decisions).filter((r) => !r.cureOf);
  const baseShort = CURRENCIES.filter((c) => base[c].shortfall > 0);
  const pendShort = CURRENCIES.filter((c) => withPending[c].shortfall > 0 && base[c].shortfall <= 0);
  const plan = planFunding(data, withPending);
  const sources = [...new Set(plan.flatMap((n) => n.steps.filter((s) => s.kind === 'fx').map((s) => CURRENCY_NAME[s.from])))];
  const allCovered = plan.every((n) => n.uncovered <= 0);

  // ── Q3 ──
  const open = openRequests(data, state.decisions);
  const evals = open.map((r) => evaluations.get(r.id)!);
  const count = (v: string) => evals.filter((e) => e.verdict === v).length;
  const decided = data.requests.length - open.length;
  const dueToday = open.filter((r) => r.deadline <= data.asOf);

  const sourceNote = (c: Currency) => {
    const accounts = sp.accounts.filter((h) => h.currency === c);
    const inst = [...new Set(accounts.map((h) => data.institutions.find((i) => i.id === h.institution)!.name))];
    const oldest = accounts.map((h) => h.valuationDate).sort()[0];
    return `${inst.join('・')}${oldest && oldest < data.asOf ? `（${formatDate(oldest, { weekday: false })}の明細）` : ''}`;
  };

  return (
    <main className="page" id="main" tabIndex={-1}>
      <h1 className="visually-hidden">ホーム</h1>
      <p className="lede">
        東京{formatDateTimeW(data.asOfTime)}、ニューヨーク{formatDateTimeW(data.asOfNy)}の時点の答えです。6つの金融機関と直接保有の資産（総資産
        {disp.jpy(t.assetsJPY)}）を、本人・法人・財団・信託の名義をまたいでまとめています。
      </p>

      {loan && st && need ? (
        <QA question="担保は、いくら足りない？" id="q1">
          {st.status !== 'ok' && cureOpen ? (
            <>
              <p className="label">銀行に返す額（返済で戻す場合）</p>
              <p className="hero">{formatMoney(need.cashRounded, loan.currency)}</p>
              {deadline ? (
                <p className="answer">
                  期限は東京{formatDateTimeW(deadline.tokyo)}（ニューヨーク{formatDateTimeW(deadline.ny)}）。あと
                  {formatDuration(minutesBetween(data.asOfTime, deadline.tokyo))}です。
                </p>
              ) : null}
              <p>
                {data.scene.cause}で、自社株の終値が{formatPrice(data.stock.prevClose, data.stock.currency)}から{formatPrice(data.stock.close, data.stock.currency)}に下がりました（
                {formatPct(change)}）。担保の比率は{formatPct(st.prevLtv)}から{formatPct(st.ltv)}になり、銀行の基準{formatPct(loan.callLtv, 0)}を超えています。
                {formatMoney(need.cashRounded, loan.currency)}を返すか、米国債を時価{formatMoney(need.treasuryValue, loan.currency)}分（{formatPct(loan.advanceRate.treasury, 0)}で数える）担保に足せば、目標の
                {formatPct(loan.targetLtv, 0)}に戻ります。
              </p>
            </>
          ) : st.status !== 'ok' ? (
            <p className="answer">
              <Alert>
                担保の比率が{formatPct(st.ltv)}で、銀行の基準{formatPct(loan.callLtv, 0)}を超えています。比率を戻す案件がありません。
              </Alert>
            </p>
          ) : cureDone && cure ? (
            <>
              <p className="answer">
                足りています。返済（{cure.id}、{formatMoney(cure.amount, cure.currency)}）を決裁し、比率は{formatPct(st.ltv)}に戻ります。
              </p>
              <p>
                次に追加担保を求められるのは、株価が{formatPrice(st.callPrice, data.stock.currency)}（今日から{formatPct(st.dropToCall)}下）を割ったときです。強制売却の基準に届く株価は
                {formatPrice(st.salePrice, data.stock.currency)}です。
              </p>
            </>
          ) : (
            <p className="answer">
              足りています。担保の比率は{formatPct(st.ltv)}で、銀行の基準{formatPct(loan.callLtv, 0)}を下回っています。
            </p>
          )}
          <LtvGauge loan={loan} marks={marks} title="担保の比率（借入 ÷ 担保の株の価値）" />
          <p className="more">
            <a href={href('collateral')}>担保を詳しく見る（締め切りまでの手段、株価がさらに下がったとき）</a>
          </p>
        </QA>
      ) : null}

      <QA question="自社株を売らずに、乗り切れる？" id="q2">
        {cure && cureOpen && cureEval ? (
          <>
            <p className="answer">
              {covered ? (
                <>乗り切れます。</>
              ) : (
                <Alert>今日動かせる現金だけでは足りません。米国債を担保に足してください。</Alert>
              )}
            </p>
            {covered ? (
              <p>
                返済の{formatMoney(cure.amount, cure.currency)}は、{CURRENCY_NAME[cure.currency]}の預金
                {fundSteps.length
                  ? `と、${joinJa(fundSteps.map((s) => `${CURRENCY_NAME[s.from]}から両替する${formatMoney(s.amountTo, s.to)}`))}`
                  : ''}
                で払えます。
                {sameDay?.cutoff ? (
                  <Alert>
                    両替は、今日{formatTime(sameDay.cutoff.tokyo)}（東京）までに当日決済で行います。
                  </Alert>
                ) : null}
              </p>
            ) : null}
          </>
        ) : cureDone && cure ? (
          <>
            <p className="answer">乗り切れます。返済（{cure.id}）は決裁済みです。</p>
            {state.decisions[cure.id]?.conditions?.length ? (
              <p>
                決裁の条件：<Alert>{state.decisions[cure.id]!.conditions!.join('')}</Alert>
              </p>
            ) : null}
          </>
        ) : (
          <p className="answer">いま、自社株を売る必要はありません。</p>
        )}
        <p>
          {baseShort.length === 0 ? (
            <>
              {cure && (cureOpen || cureDone) ? '返したあとも、' : ''}来月末（{formatDate(end, { weekday: false })}）まで、どの通貨も安全水準を下回りません。
            </>
          ) : (
            <>
              <Alert>{whenEach(baseShort.map((c) => ({ currency: c, date: base[c].firstBreach! })), data.asOf)}</Alert>
              安全水準を下回ります。
            </>
          )}
          {others.length > 0 ? (
            pendShort.length === 0 ? (
              <>ほかの承認待ち{others.length}件をすべて実行しても、困りません。</>
            ) : (
              <>
                ただし、ほかの承認待ち{others.length}件もすべて実行すると、
                <Alert>{whenEach(pendShort.map((c) => ({ currency: c, date: withPending[c].firstBreach! })), data.asOf)}</Alert>
                安全水準を下回ります。
                {allCovered && sources.length > 0 ? `${joinJa(sources)}から両替すれば足ります。` : '手当てをしても足りません。'}
              </>
            )
          ) : null}
        </p>
        {settled && canMeetCalls ? (
          <p>
            株価がさらに下がっても、{cure && (cureOpen || cureDone) ? '返したあとは、' : ''}次の要求には手元の現金と米国債で応じられるので、あと
            {formatPct(settled.dropToSale)}（{formatPrice(settled.salePrice, data.stock.currency)}）下がるまでは、担保の株は売られません。
            {settledWithTreasury && settledWithTreasury.salePrice < settled.salePrice - 1e-6
              ? `米国債を先に担保に足しておけば、あと${formatPct(settledWithTreasury.dropToSale)}（${formatPrice(settledWithTreasury.salePrice, data.stock.currency)}）までです。`
              : ''}
          </p>
        ) : null}
        <div className="scroll-x">
          <table className="tbl">
            <caption className="visually-hidden">通貨ごとの、今日動かせるお金と来月末までの残高</caption>
            <thead>
              <tr>
                <th scope="col" rowSpan={2}>
                  通貨
                </th>
                <th scope="col" rowSpan={2} className="r">
                  今日動かせる
                </th>
                <th scope="colgroup" colSpan={2} className="c th-group">
                  来月末までで、最も少ない日
                </th>
                <th scope="col" rowSpan={2} className="r">
                  安全水準
                </th>
                <th scope="col" rowSpan={2}>
                  推移
                </th>
              </tr>
              <tr>
                <th scope="col" className="r">
                  返済を含む予定
                </th>
                <th scope="col" className="r">
                  承認待ちも実行
                </th>
              </tr>
            </thead>
            <tbody>
              {CURRENCIES.map((c) => {
                const b = base[c];
                const w = withPending[c];
                const bBelow = b.shortfall > 0;
                const wBelow = w.shortfall > 0;
                return (
                  <tr key={c}>
                    <th scope="row" className="th-note">
                      <span className="nowrap">{CURRENCY_NAME[c]}</span>
                      <span className="cellnote">{sourceNote(c)}</span>
                    </th>
                    <td className="r num">
                      {formatMoney(sp.byCurrency[c], c)}
                      {c !== disp.currency ? <span className="cellnote">{disp.local(sp.byCurrency[c], c)}</span> : null}
                    </td>
                    <td className={`r num${bBelow ? ' is-alert' : ''}`}>
                      {formatMoney(b.min.balance, c)}
                      <span className={bBelow ? 'cellnote' : 'cellnote muted'}>{b.min.date === data.asOf ? '今日' : formatDate(b.min.date, { weekday: false })}</span>
                    </td>
                    <td className={`r num${wBelow ? ' is-alert' : ''}`}>
                      {formatMoney(w.min.balance, c)}
                      <span className={wBelow ? 'cellnote' : 'cellnote muted'}>{w.min.date === data.asOf ? '今日' : formatDate(w.min.date, { weekday: false })}</span>
                    </td>
                    <td className="r num muted">{formatMoney(b.buffer, c)}</td>
                    <td>
                      <Sparkline fc={w} start={data.asOf} end={end} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <details className="details">
          <summary>今日動かせる{disp.jpy(sp.totalJPY)}に、何を数えていないか</summary>
          <table className="tbl tbl--waterfall">
            <tbody>
              <tr>
                <th scope="row">現金・預金の全体</th>
                <td className="r num">{disp.jpy(sp.allCashJPY)}</td>
                <td className="muted" />
              </tr>
              <tr>
                <th scope="row">財団と娘の信託の預金</th>
                <td className="r num">{disp.jpy(-sp.excluded.restricted)}</td>
                <td className="muted">使いみちが決まっていて、本人の判断では動かせない</td>
              </tr>
              <tr>
                <th scope="row">満期前の定期預金</th>
                <td className="r num">{disp.jpy(-sp.excluded.timeDeposit)}</td>
                <td className="muted">解約すれば1週間以内に使える（手数料あり）</td>
              </tr>
              {sp.excluded.pledged > 0 ? (
                <tr>
                  <th scope="row">借入の担保に入っている預金</th>
                  <td className="r num">{disp.jpy(-sp.excluded.pledged)}</td>
                  <td className="muted" />
                </tr>
              ) : null}
              <tr className="total">
                <th scope="row">今日動かせるお金</th>
                <td className="r num">{disp.jpy(sp.totalJPY)}</td>
                <td className="muted">総資産の{formatPct(sp.totalJPY / t.assetsJPY)}</td>
              </tr>
            </tbody>
          </table>
        </details>
        <p className="more">
          <a href={href('cashflow')}>資金繰りを詳しく見る（想定の切り替え、手当て案、入出金の一覧）</a>
        </p>
      </QA>

      <QA question="この支払いや投資を、承認してよい？" id="q3">
        {open.length > 0 ? (
          <>
            <p className="answer">
              {dueToday.length > 0 ? `今日のうちに決めるのは${dueToday.length}件です。` : ''}
              承認待ち{open.length}件のうち、そのまま承認してよいのは{count('ok')}件です。
            </p>
            <p>
              {[
                count('conditional') ? `条件付きで承認できるものが${count('conditional')}件` : '',
                count('council') ? `${data.policy.escalationBody}が必要なものが${count('council')}件` : '',
              ]
                .filter(Boolean)
                .join('、')}
              {count('conditional') || count('council') ? 'あります。' : ''}
              {decided > 0 ? `決裁済みは${decided}件です。` : ''}
            </p>
            <ul className="reqlist">
              {evals
                .slice()
                .sort((a, b) => (a.request.deadline === b.request.deadline ? order(a.verdict) - order(b.verdict) : a.request.deadline < b.request.deadline ? -1 : 1))
                .map((e) => {
                  const r = e.request;
                  const escalated = statusOf(state.decisions, r.id) === 'escalated';
                  return (
                    <li key={r.id}>
                      <a className="reqlist__row" href={href('approvals', r.id)}>
                        <Verdict verdict={e.verdict} label={escalated ? `${data.policy.escalationBody}に付議済み` : undefined} />
                        <span className="reqlist__title">{r.title}</span>
                        <span className="reqlist__amount num">
                          {formatMoney(r.amount, r.currency)}
                          {r.currency !== disp.currency ? <span className="muted">（{disp.jpy(toJPY(r.amount, r.currency, data.fx))}）</span> : null}
                        </span>
                        <span className={`reqlist__date${r.deadline <= data.asOf ? ' is-alert' : ' muted'}`}>
                          決裁期限 {r.deadline <= data.asOf ? '今日' : formatDate(r.deadline)}
                        </span>
                      </a>
                    </li>
                  );
                })}
            </ul>
          </>
        ) : (
          <p className="answer">承認待ちの案件はありません。決裁済みは{decided}件です。</p>
        )}
        <p className="more">
          <a href={href('approvals')}>承認の一覧と決裁の記録を見る</a>
        </p>
      </QA>
    </main>
  );
}

function order(v: string): number {
  return v === 'ok' ? 0 : v === 'conditional' ? 1 : 2;
}
