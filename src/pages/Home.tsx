import { endOfNextMonth, formatDate } from '../domain/dates';
import { forecast, statusOf } from '../domain/forecast';
import { planFunding } from '../domain/funding';
import { CURRENCY_NAME } from '../domain/labels';
import { formatMoney, formatPct, toJPY } from '../domain/money';
import { spendable, totals } from '../domain/portfolio';
import { CURRENCIES, type Currency } from '../domain/types';
import { href } from '../state/router';
import { openRequests, standardScenario, useApp } from '../state/store';
import { Sparkline } from '../ui/charts';
import { Alert, QA, useDisplay, Verdict } from '../ui/common';

function joinJa(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join('、')}と${items[items.length - 1]}`;
}

/** 「英ポンドは12月31日に、シンガポールドルは1月15日に」 */
function whenEach(items: { currency: Currency; date: string }[]): string {
  return items.map((i) => `${CURRENCY_NAME[i.currency]}は${formatDate(i.date, { weekday: false })}に`).join('、');
}

export function Home() {
  const { state, data, evaluations } = useApp();
  const disp = useDisplay();
  const t = totals(data);
  const sp = spendable(data);
  const end = endOfNextMonth(data.asOf);

  // ── Q2 ──
  const base = forecast(data, state.decisions, standardScenario(data, false));
  const withPending = forecast(data, state.decisions, standardScenario(data, true));
  const open = openRequests(data, state.decisions);
  const baseShort = CURRENCIES.filter((c) => base[c].shortfall > 0);
  const pendShort = CURRENCIES.filter((c) => withPending[c].shortfall > 0 && base[c].shortfall <= 0);
  const plan = planFunding(data, withPending);
  const sources = [...new Set(plan.flatMap((n) => n.steps.filter((s) => s.kind === 'fx').map((s) => CURRENCY_NAME[s.from])))];
  const allCovered = plan.every((n) => n.uncovered <= 0);

  // ── Q3 ──
  const evals = open.map((r) => evaluations.get(r.id)!);
  const count = (v: string) => evals.filter((e) => e.verdict === v).length;
  const decided = data.requests.length - open.length;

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
        {formatDate(data.asOf, { year: true })} 9:00 時点の答えです。6つの金融機関と直接保有の資産を、4世代19人の分まとめています。
      </p>

      <QA question="今いるお金は、いくらある？" id="q1">
        <p className="label">今日動かせるお金</p>
        <p className="hero">{disp.jpy(sp.totalJPY)}</p>
        <p>
          総資産{disp.jpy(t.assetsJPY)}のうち{formatPct(sp.totalJPY / t.assetsJPY)}です。残りの大半は家業の株式・不動産・ファンドで、すぐには現金になりません。1週間あれば、定期預金の解約と上場株式・国債の売却で、約{disp.jpy(sp.withinWeekJPY)}まで用意できます。
        </p>
        <div className="share" aria-hidden="true">
          <span className="share__fill" style={{ width: `${(sp.totalJPY / t.assetsJPY) * 100}%` }} />
          <span className="share__rest" style={{ width: `${(sp.withinWeekJPY / t.assetsJPY) * 100 - (sp.totalJPY / t.assetsJPY) * 100}%` }} />
        </div>
        <p className="share__legend">
          <span className="key key--dark">今日動かせる {formatPct(sp.totalJPY / t.assetsJPY)}</span>
          <span className="key key--light">1週間以内なら {formatPct(sp.withinWeekJPY / t.assetsJPY)}まで</span>
          <span className="key key--none">それ以外 {formatPct(1 - sp.withinWeekJPY / t.assetsJPY)}</span>
        </p>
        <div className="scroll-x">
          <table className="tbl">
            <caption className="visually-hidden">通貨ごとの、今日動かせるお金</caption>
            <thead>
              <tr>
                <th scope="col">通貨</th>
                <th scope="col" className="r">
                  今日動かせる額
                </th>
                <th scope="col" className="r">
                  {disp.currency === 'JPY' ? '円に換えると' : `${CURRENCY_NAME[disp.currency]}に換えると`}
                </th>
                <th scope="col">口座</th>
              </tr>
            </thead>
            <tbody>
              {CURRENCIES.map((c) => (
                <tr key={c}>
                  <th scope="row" className="nowrap">
                    {CURRENCY_NAME[c]}
                  </th>
                  <td className="r num">{formatMoney(sp.byCurrency[c], c)}</td>
                  <td className="r num">{disp.local(sp.byCurrency[c], c)}</td>
                  <td className="muted">{sourceNote(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details className="details">
          <summary>家族全体の現金から、何を除いているか</summary>
          <table className="tbl tbl--waterfall">
            <tbody>
              <tr>
                <th scope="row">家族全体の現金・預金</th>
                <td className="r num">{disp.jpy(sp.familyCashJPY)}</td>
                <td className="muted" />
              </tr>
              <tr>
                <th scope="row">家族それぞれの個人口座</th>
                <td className="r num">{disp.jpy(-sp.excluded.personal)}</td>
                <td className="muted">本人のお金で、代表は動かせない</td>
              </tr>
              <tr>
                <th scope="row">第4世代のための信託</th>
                <td className="r num">{disp.jpy(-sp.excluded.trust)}</td>
                <td className="muted">教育と生活のためにだけ使える</td>
              </tr>
              <tr>
                <th scope="row">満期前の定期預金</th>
                <td className="r num">{disp.jpy(-sp.excluded.timeDeposit)}</td>
                <td className="muted">解約すれば1週間以内に使える（手数料あり）</td>
              </tr>
              <tr>
                <th scope="row">借入の担保に入っている預金</th>
                <td className="r num">{disp.jpy(-sp.excluded.pledged)}</td>
                <td className="muted">ロンドン邸宅ローンの担保</td>
              </tr>
              <tr className="total">
                <th scope="row">今日動かせるお金</th>
                <td className="r num">{disp.jpy(sp.totalJPY)}</td>
                <td className="muted" />
              </tr>
            </tbody>
          </table>
        </details>
      </QA>

      <QA question="投資しても、来月の支払いに困らない？" id="q2">
        <p className="answer">
          {baseShort.length === 0 ? (
            <>予定どおりの支払いなら、来月末（{formatDate(end, { weekday: false })}）まで困りません。</>
          ) : (
            <>
              予定どおりの支払いだけでも、
              <Alert>{whenEach(baseShort.map((c) => ({ currency: c, date: base[c].firstBreach! })))}</Alert>
              安全水準を下回ります。
            </>
          )}
        </p>
        {open.length > 0 ? (
          <p>
            {pendShort.length === 0 ? (
              <>承認待ちの{open.length}件をすべて実行しても、来月末まで困りません。</>
            ) : (
              <>
                ただし、承認待ちの{open.length}件をすべて実行すると、
                <Alert>{whenEach(pendShort.map((c) => ({ currency: c, date: withPending[c].firstBreach! })))}</Alert>
                安全水準を下回ります。
                {allCovered && sources.length > 0
                  ? `${pendShort.length > 1 ? 'どちらも、' : ''}${joinJa(sources)}の余剰から両替すれば足ります。`
                  : '手当てをしても足りません。資金繰りの画面で手当てを確かめてください。'}
              </>
            )}
          </p>
        ) : (
          <p>承認待ちの案件はありません。</p>
        )}
        <div className="scroll-x">
          <table className="tbl">
            <caption className="visually-hidden">通貨ごとの、来月末までの残高</caption>
            <thead>
              <tr>
                <th scope="col" rowSpan={2}>
                  通貨
                </th>
                <th scope="col" rowSpan={2} className="r">
                  今日
                </th>
                <th scope="colgroup" colSpan={2} className="c th-group">
                  来月末までで、最も少ない日
                </th>
                <th scope="col" rowSpan={2} className="r">
                  安全水準
                </th>
                <th scope="col" rowSpan={2}>
                  推移（承認待ちも実行）
                </th>
              </tr>
              <tr>
                <th scope="col" className="r">
                  予定どおり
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
                const wBelow = w.shortfall > 0;
                return (
                  <tr key={c}>
                    <th scope="row" className="nowrap">
                      {CURRENCY_NAME[c]}
                    </th>
                    <td className="r num">{formatMoney(b.start, c)}</td>
                    <td className="r num">
                      {formatMoney(b.min.balance, c)}
                      <span className="muted">（{formatDate(b.min.date, { weekday: false })}）</span>
                    </td>
                    <td className={`r num${wBelow ? ' is-alert' : ''}`}>
                      {formatMoney(w.min.balance, c)}
                      <span className={wBelow ? '' : 'muted'}>（{formatDate(w.min.date, { weekday: false })}）</span>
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
        <p className="more">
          <a href={href('cashflow')}>資金繰りを詳しく見る（想定の切り替え、手当て案、入出金の一覧）</a>
        </p>
      </QA>

      <QA question="この投資や支払いを、承認してよい？" id="q3">
        {open.length > 0 ? (
          <>
            <p className="answer">
              承認待ち{open.length}件のうち、そのまま承認してよいのは{count('ok')}件です。
            </p>
            <p>
              {[
                count('conditional') ? `条件付きで承認できるものが${count('conditional')}件` : '',
                count('council') ? `家族会議が必要なものが${count('council')}件` : '',
              ]
                .filter(Boolean)
                .join('、')}
              {count('conditional') || count('council') ? 'あります。' : ''}
              {decided > 0 ? `決裁済みは${decided}件です。` : ''}
            </p>
            <ul className="reqlist">
              {evals
                .slice()
                .sort((a, b) => order(a.verdict) - order(b.verdict) || (a.request.deadline < b.request.deadline ? -1 : 1))
                .map((e) => {
                  const r = e.request;
                  const escalated = statusOf(state.decisions, r.id) === 'escalated';
                  return (
                    <li key={r.id}>
                      <a className="reqlist__row" href={href('approvals', r.id)}>
                        <Verdict verdict={e.verdict} label={escalated ? '家族会議に付議済み' : undefined} />
                        <span className="reqlist__title">{r.title}</span>
                        <span className="reqlist__amount num">
                          {formatMoney(r.amount, r.currency)}
                          {r.currency !== disp.currency ? <span className="muted">（{disp.jpy(toJPY(r.amount, r.currency, data.fx))}）</span> : null}
                        </span>
                        <span className="reqlist__date muted">決裁期限 {formatDate(r.deadline)}</span>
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
