import {
  cashSources,
  cureNeed,
  cureOptions,
  cureRequests,
  defenseLadder,
  inBlackout,
  loanState,
  pledgeSources,
  primaryLoan,
  sceneTimeline,
  stressTable,
  type DefenseKey,
  type Posture,
  type SceneEvent,
} from '../domain/collateral';
import { formatDate, formatDateTimeW, formatDuration, formatTime } from '../domain/dates';
import { isApproved, isOpen, statusOf } from '../domain/forecast';
import { CURRENCY_NAME } from '../domain/labels';
import { formatMoney, formatPct, formatPrice, formatShares } from '../domain/money';
import { href } from '../state/router';
import { useApp } from '../state/store';
import { LtvGauge, type GaugeMark } from '../ui/charts';
import { Alert, CheckMark, Marked, PageHead, Section, useDisplay } from '../ui/common';

const DEFENSE_NAME: Record<DefenseKey, string> = {
  cash: '手元の現金で',
  treasury: '米国債も担保に',
  equity: '米国株式も担保に',
};

export function Collateral() {
  const { state, data, evaluations } = useApp();
  const disp = useDisplay();
  const loan = primaryLoan(data);

  if (!loan) {
    return (
      <main className="page" id="main" tabIndex={-1}>
        <PageHead title="担保" answer="株を担保にした借入はありません。" />
      </main>
    );
  }

  const ccy = loan.currency;
  const sc = data.stock.currency;
  const st = loanState(data, state.decisions, loan);
  const unpaid = loanState(data, {}, loan);
  const need = cureNeed(unpaid);
  const cure = cureRequests(data, loan.id)[0];
  const cureStatus = cure ? statusOf(state.decisions, cure.id) : undefined;
  const cureOpen = cureStatus !== undefined && isOpen(cureStatus);
  const cureDone = cureStatus !== undefined && isApproved(cureStatus);
  const cureEval = cure ? evaluations.get(cure.id) : undefined;
  const afterCure = cure ? loanState(data, cureDone ? state.decisions : {}, loan, { extraRepay: cureDone ? 0 : cure.amount }) : undefined;
  const pledges = pledgeSources(data, loan);
  const treasury = pledges.find((p) => p.kind === 'treasury');
  const equity = pledges.find((p) => p.kind === 'equity');
  const sources = cashSources(data, state.decisions, loan);
  const ladder = defenseLadder(data, state.decisions, loan);
  const stress = stressTable(data, state.decisions, loan);
  const options = cureOptions(data, loan);
  // 今日の要求に応じたあとの姿（返済の案件どおりに返した、または決裁済み）
  const settled = cureOpen || cureDone ? options.repay : undefined;
  const timeline = sceneTimeline(data);
  const change = data.stock.close / data.stock.prevClose - 1;
  const lender = data.institutions.find((i) => i.id === loan.institution)!;
  const deadline = loan.call?.deadline;
  const fxCost = cureEval?.funding?.steps.reduce((s, x) => s + x.costJPY, 0) ?? 0;
  const fxSteps = cureEval?.funding?.steps.filter((s) => s.kind === 'fx') ?? [];
  const blackout = inBlackout(data);
  const maturing = data.flows.find((f) => f.category === 'maturity' && f.currency === ccy);

  const marks: GaugeMark[] =
    cureOpen && afterCure
      ? [
          { value: st.ltv, label: `今日 ${formatPct(st.ltv)}`, tone: 'now' },
          { value: afterCure.ltv, label: `返したあと ${formatPct(afterCure.ltv)}`, tone: 'after' },
        ]
      : cureDone
        ? [
            { value: unpaid.ltv, label: `返す前 ${formatPct(unpaid.ltv)}`, tone: 'before' },
            { value: st.ltv, label: `返したあと ${formatPct(st.ltv)}`, tone: 'now' },
          ]
        : [{ value: st.ltv, label: `今日 ${formatPct(st.ltv)}`, tone: 'now' }];

  const eventText = (e: SceneEvent): string => {
    switch (e.kind) {
      case 'close':
        return `自社株の終値が${formatPrice(data.stock.close, sc)}に（前日の${formatPrice(data.stock.prevClose, sc)}から${formatPct(change)}）`;
      case 'notice':
        return `${lender.name}から、追加担保の要求が届く（返済か追加の担保で、比率を${formatPct(loan.targetLtv, 0)}に戻す）`;
      case 'now':
        return 'いま';
      case 'fx':
        return `円・ユーロ・英ポンドを、当日決済で${CURRENCY_NAME[ccy]}に両替できる締め切り`;
      case 'deadline':
        return '返済か追加の担保の締め切り';
    }
  };

  return (
    <main className="page" id="main" tabIndex={-1}>
      <PageHead
        title="担保"
        answer={
          st.status !== 'ok' && cureOpen ? (
            <>
              <Alert>{formatMoney(need.cashRounded, ccy)}足りません。</Alert>
              {deadline ? `期限は東京${formatDateTimeW(deadline.tokyo)}（ニューヨーク${formatDateTimeW(deadline.ny)}）です。` : null}
            </>
          ) : cureDone ? (
            <>足りています。返済を決裁し、担保の比率は{formatPct(st.ltv)}に戻ります。</>
          ) : st.status !== 'ok' ? (
            <Alert>担保の比率が{formatPct(st.ltv)}で、銀行の基準を超えています。</Alert>
          ) : (
            <>足りています。担保の比率は{formatPct(st.ltv)}で、銀行の基準{formatPct(loan.callLtv, 0)}を下回っています。</>
          )
        }
      >
        <p className="lede">
          {data.stock.exchange}に上場している自社株が、{data.scene.cause}で{formatPct(Math.abs(change))}下がりました。この株を担保にした借入（{lender.name}、
          {formatMoney(loan.balance, ccy)}）は、担保の比率（借入 ÷ 担保の株の価値）が{formatPct(loan.callLtv, 0)}を超えると、返済か追加の担保を求められ、
          {formatPct(loan.saleLtv, 0)}に届くと銀行が担保の株を売ります。
        </p>
      </PageHead>

      <Section title="時刻" note="東京とニューヨークは14時間ちがいます。行動の期限は東京の時刻で先に書いています。">
        <div className="scroll-x">
          <table className="tbl tbl--stack timeline">
            <thead>
              <tr>
                <th scope="col">東京</th>
                <th scope="col">ニューヨーク</th>
                <th scope="col">起きること</th>
                <th scope="col" className="r">
                  いまから
                </th>
              </tr>
            </thead>
            <tbody>
              {timeline.map((e) => (
                <tr key={e.kind} className={`timeline__row timeline__row--${e.state}${e.kind === 'deadline' || e.kind === 'fx' ? ' timeline__row--due' : ''}`}>
                  <td className="nowrap num" data-label="東京">
                    {formatDateTimeW(e.at.tokyo)}
                  </td>
                  <td className="nowrap num muted" data-label="ニューヨーク">
                    {formatDateTimeW(e.at.ny)}
                  </td>
                  <th scope="row">{eventText(e)}</th>
                  <td className={`r nowrap${e.state === 'now' ? ' is-blank' : ''}`} data-label="いまから">
                    {e.state === 'past' ? <span className="muted">済み</span> : e.state === 'now' ? '' : `あと${formatDuration(e.minutesFromNow)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="担保の比率">
        <LtvGauge loan={loan} marks={marks} title="担保の比率（借入 ÷ 担保の株の価値）" />
        <dl className="facts">
          <dt>借入の残高</dt>
          <dd className="num">
            {formatMoney(st.balance, ccy)}
            {st.repaid > 0 ? <span className="muted">（返済前は{formatMoney(loan.balance, ccy)}）</span> : null}
            <span className="muted">　年{formatPct(loan.rate)}</span>
          </dd>
          <dt>担保</dt>
          <dd className="num">
            自社株{formatShares(loan.pledgedShares)} × {formatPrice(st.price, sc)} = {formatMoney(st.collateralValue, ccy)}
            <span className="muted">（前日は{formatMoney(loan.pledgedShares * data.stock.prevClose, ccy)}）</span>
          </dd>
          <dt>比率</dt>
          <dd className={`num${st.status !== 'ok' ? ' is-alert' : ''}`}>
            {formatPct(st.ltv)}
            <span className="muted">{st.repaid > 0 ? `（返す前は${formatPct(unpaid.ltv)}）` : `（前日の終値では${formatPct(st.prevLtv)}）`}</span>
          </dd>
          <dt>銀行の決まり</dt>
          <dd>
            目標{formatPct(loan.targetLtv, 0)}。{formatPct(loan.callLtv, 0)}を超えると追加担保の要求、{formatPct(loan.saleLtv, 0)}で強制売却。追加の担保は、米国債を
            {formatPct(loan.advanceRate.treasury, 0)}、株式を{formatPct(loan.advanceRate.equity, 0)}で数える。
          </dd>
          <dt>要求が来る株価</dt>
          <dd className="num">
            {formatPrice(st.callPrice, sc)}
            <span className="muted">
              {st.dropToCall < 0 ? '（今の株価はこれより下）' : `（今日からあと${formatPct(st.dropToCall)}下）`}
            </span>
          </dd>
          <dt>強制売却になる株価</dt>
          <dd className="num">
            {formatPrice(st.salePrice, sc)}
            <span className="muted">（今日からあと{formatPct(st.dropToSale)}下）</span>
          </dd>
          <dt>自社株の売買</dt>
          <dd>
            {blackout ? (
              <>
                売れません。{data.blackout.reason}（{formatDate(data.blackout.from, { weekday: false })}〜{formatDate(data.blackout.to, { weekday: false })}）。
              </>
            ) : (
              <>売買禁止期間ではありません。ただし売れば、市場に売りのサインとして伝わります。</>
            )}
          </dd>
        </dl>
      </Section>

      <Section
        title="締め切りまでに、どう戻すか"
        note={`${
          cure ? `${cure.requester.name}（${cure.requester.role}）は、1の「現金で返す」で起案しています（${cure.id}）。` : ''
        }担保の一部を米国債にすると、株価が下がっても比率が上がりにくくなり、強制売却になる株価が下がります（2と3）。`}
      >
        <div className="scroll-x">
          <table className="tbl tbl--rows tbl--stack options">
            <thead>
              <tr>
                <th scope="col">手段</th>
                <th scope="col" className="r">
                  要る額
                </th>
                <th scope="col">締め切りに間に合うか</th>
                <th scope="col">費用と、そのあと</th>
                <th scope="col" className="r">
                  次の要求が来る株価
                </th>
                <th scope="col" className="r">
                  強制売却になる株価
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">
                  1. 現金で返す
                  {cure ? (
                    <a className="cellnote" href={href('approvals', cure.id)}>
                      {cure.id}
                      {cureDone ? '（決裁済み）' : '（承認待ち）'}
                    </a>
                  ) : null}
                </th>
                <td className="r num" data-label="要る額">{formatMoney(need.cashRounded, ccy)}</td>
                <td data-label="間に合うか">
                  <Marked status="ok">
                    間に合う。{CURRENCY_NAME[ccy]}の預金
                    {fxSteps.length
                      ? `と、${fxSteps.map((s) => `${CURRENCY_NAME[s.from]}からの両替${formatMoney(s.amountTo, s.to)}`).join('、')}（${
                          fxSteps[0].cutoff ? `今日${formatTime(fxSteps[0].cutoff.tokyo)}まで` : formatDate(fxSteps[0].executeBy)
                        }）`
                      : ''}
                    で払う。
                  </Marked>
                </td>
                <td data-label="費用と、そのあと">
                  {fxCost > 0 ? `両替のコスト約${formatMoney(fxCost, 'JPY')}。` : ''}返した分の利息が年{formatMoney(need.cashRounded * loan.rate, ccy)}減る。手元の現金は減る。
                </td>
                <PostureCells p={options.repay} currency={sc} />
              </tr>
              {treasury && options.pledge ? (
                <tr>
                  <th scope="row">2. 米国債を担保に足す</th>
                  <td className="r num" data-label="要る額">
                    <span>
                      時価{formatMoney(need.treasuryValue, ccy)}
                      <span className="cellnote">手元は{formatMoney(treasury.value, ccy)}</span>
                    </span>
                  </td>
                  <td data-label="間に合うか">
                    <Marked status="ok">間に合う。同じ銀行の中で、担保の口座へ移す。</Marked>
                  </td>
                  <td data-label="費用と、そのあと">
                    売らないので、税金も売却の費用もかからない。米国債の{formatPct(need.treasuryValue / treasury.value, 0)}が担保に縛られる
                    {maturing ? `（${formatDate(maturing.date, { weekday: false })}に償還する${formatMoney(maturing.amount, ccy)}も、担保の口座に残る）` : ''}。
                  </td>
                  <PostureCells p={options.pledge} currency={sc} />
                </tr>
              ) : null}
              {options.repayAndPledge ? (
                <tr>
                  <th scope="row">3. 1のうえで、米国債もすべて担保に足す</th>
                  <td className="r num" data-label="要る額">
                    <span>
                      {formatMoney(need.cashRounded, ccy)}
                      <span className="cellnote">と、米国債{formatMoney(options.treasuryValue, ccy)}</span>
                    </span>
                  </td>
                  <td data-label="間に合うか">
                    <Marked status="ok">間に合う。</Marked>
                  </td>
                  <td data-label="費用と、そのあと">1の費用に加えて、米国債がすべて担保に縛られる。</td>
                  <PostureCells p={options.repayAndPledge} currency={sc} />
                </tr>
              ) : null}
              {equity ? (
                <tr>
                  <th scope="row">4. 米国株式を担保に足す</th>
                  <td className="r num" data-label="要る額">
                    <span>
                      時価{formatMoney(need.equityValue, ccy)}
                      <span className="cellnote">手元は{formatMoney(equity.value, ccy)}</span>
                    </span>
                  </td>
                  <td data-label="間に合うか">
                    <Marked status={equity.value >= need.equityValue ? 'ok' : 'ng'}>
                      {equity.value >= need.equityValue ? '間に合う。' : `これだけでは足りない（${formatPct(loan.advanceRate.equity, 0)}でしか数えない）。`}
                    </Marked>
                  </td>
                  <td data-label="費用と、そのあと">売らないので、税金はかからない。株価がそろって下がれば、担保の価値も減る。</td>
                  <td className="r muted is-blank" data-label="次の要求">—</td>
                  <td className="r muted is-blank" data-label="強制売却">—</td>
                </tr>
              ) : null}
              <tr>
                <th scope="row">5. 米国株式を売って返す</th>
                <td className="r num" data-label="要る額">{formatMoney(need.cashRounded, ccy)}</td>
                <td data-label="間に合うか">
                  <Marked status="ng">間に合わない。売っても、受け渡しが翌営業日。</Marked>
                </td>
                <td data-label="費用と、そのあと">売却益に税金がかかる。</td>
                <td className="r muted is-blank" data-label="次の要求">—</td>
                <td className="r muted is-blank" data-label="強制売却">—</td>
              </tr>
              <tr>
                <th scope="row">6. 自社株を売る</th>
                <td className="r num muted is-blank" data-label="要る額">—</td>
                <td data-label="間に合うか">
                  <Marked status="ng">
                    {blackout ? `できない。売買禁止期間（${formatDate(data.blackout.to, { weekday: false })}まで）。` : '受け渡しが翌営業日で、間に合わない。'}
                  </Marked>
                </td>
                <td data-label="費用と、そのあと">市場に売りのサインとして伝わり、株価をさらに下げるおそれがある。</td>
                <td className="r muted is-blank" data-label="次の要求">—</td>
                <td className="r muted is-blank" data-label="強制売却">—</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="株価がさらに下がったら"
        note={`今日の要求に応じたあと（${
          cureDone ? '返済は決裁済み' : cure ? `${cure.id}のとおりに返したとみなす` : 'いまの状態'
        }）から数えます。返済に回せる現金は、来月末までの支払いと安全水準を残した額です。`}
      >
        {settled ? (
          <p className="answer">
            次の要求は{formatPrice(settled.callPrice, sc)}（あと{formatPct(settled.dropToCall)}）から。手元の現金で応じられるのは
            {formatPrice(ladder[0].price, sc)}（あと{formatPct(ladder[0].drop)}）までで、そこから下は米国債を担保に足して応じます。
            {formatPrice(settled.salePrice, sc)}（あと{formatPct(settled.dropToSale)}）を割ると、銀行が担保の株を売れるようになります。
          </p>
        ) : null}
        <div className="scroll-x">
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col" rowSpan={2}>
                  今日の終値から
                </th>
                <th scope="col" rowSpan={2} className="r">
                  株価
                </th>
                <th scope="col" rowSpan={2} className="r">
                  担保の比率
                </th>
                <th scope="col" rowSpan={2} className="r">
                  {formatPct(loan.targetLtv, 0)}に戻すのに要る現金
                </th>
                <th scope="colgroup" colSpan={ladder.length} className="c th-group">
                  要求に応じられるか
                </th>
              </tr>
              <tr>
                {ladder.map((s) => (
                  <th key={s.key} scope="col" className="c">
                    {DEFENSE_NAME[s.key]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stress.map((row) => (
                <tr key={row.drop}>
                  <th scope="row" className="nowrap">
                    {row.drop === 0 ? 'そのまま' : `${formatPct(row.drop, 0)}下落`}
                  </th>
                  <td className="r num">{formatPrice(row.price, sc)}</td>
                  <td className={`r num${row.status !== 'ok' ? ' is-alert' : ''}`}>
                    {formatPct(row.ltv)}
                    {row.status === 'sale' ? <span className="cellnote">強制売却の水準</span> : row.status === 'call' ? <span className="cellnote">要求が来る</span> : null}
                  </td>
                  <td className="r num">{row.status === 'ok' ? <span className="muted">要求は来ない</span> : formatMoney(row.cashNeeded, ccy)}</td>
                  {ladder.map((s) => (
                    <td key={s.key} className="c">
                      {row.status === 'ok' ? (
                        <span className="muted">—</span>
                      ) : (
                        <CheckMark status={!row.coveredBy[s.key] ? 'ng' : row.status === 'sale' ? 'warn' : 'ok'} />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="legend">
          <span className="legend__item">
            <CheckMark status="ok" /> 自社株を売らずに応じられる
          </span>
          <span className="legend__item">
            <CheckMark status="warn" /> 応じる手段はあるが、銀行が先に売れる水準
          </span>
          <span className="legend__item">
            <CheckMark status="ng" /> 足りない
          </span>
        </p>
      </Section>

      <Section title="返済に回せる現金" note="来月末までの支払い（決裁済みの案件を含む）と安全水準を残して、今日動かせる額です。">
        <div className="scroll-x">
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">通貨</th>
                <th scope="col" className="r">
                  動かせる額
                </th>
                <th scope="col" className="r">
                  {CURRENCY_NAME[ccy]}に換えると
                </th>
                <th scope="col">締め切りに間に合うか</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.currency}>
                  <th scope="row" className="nowrap">
                    {CURRENCY_NAME[s.currency]}
                  </th>
                  <td className="r num">{formatMoney(s.available, s.currency)}</td>
                  <td className="r num">{formatMoney(s.inLoan, ccy)}</td>
                  <td>
                    <Marked status={s.sameDay ? 'ok' : 'ng'}>
                      {s.currency === ccy
                        ? '当日に送金できる'
                        : s.sameDay
                          ? `今日${formatTime(data.scene.fxCutoff.tokyo)}（東京）までなら、当日決済で両替できる`
                          : '両替の決済が翌営業日になり、間に合わない'}
                    </Marked>
                  </td>
                </tr>
              ))}
              <tr className="total">
                <th scope="row">締め切りに間に合う合計</th>
                <td />
                <td className="r num">{formatMoney(ladder[0]?.cash ?? 0, ccy)}</td>
                <td className="muted">{disp.currency !== ccy ? disp.local(ladder[0]?.cash ?? 0, ccy) : ''}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="借入">
        <div className="scroll-x">
          <table className="tbl tbl--rows">
            <thead>
              <tr>
                <th scope="col">借入</th>
                <th scope="col">貸し手</th>
                <th scope="col" className="r">
                  残高
                </th>
                <th scope="col" className="r">
                  金利
                </th>
                <th scope="col">返済期限</th>
                <th scope="col">担保</th>
              </tr>
            </thead>
            <tbody>
              {data.liabilities.map((l) => {
                const secured = data.securedLoans.find((s) => s.id === l.id);
                const balance = secured ? loanState(data, state.decisions, secured).balance : l.balance;
                return (
                  <tr key={l.id}>
                    <th scope="row">{l.name}</th>
                    <td className="muted">{data.institutions.find((i) => i.id === l.institution)?.name}</td>
                    <td className="r num">
                      {formatMoney(balance, l.currency)}
                      {balance !== l.balance ? <span className="cellnote">返済前 {formatMoney(l.balance, l.currency)}</span> : null}
                    </td>
                    <td className="r num">{formatPct(l.rate)}</td>
                    <td className="nowrap">{formatDate(l.maturity, { year: true, weekday: false })}</td>
                    <td className="muted">{secured ? `自社株${formatShares(secured.pledgedShares)}` : '物件'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
    </main>
  );
}

/** 手段ごとの、次の要求と強制売却になる株価 */
function PostureCells({ p, currency }: { p: Posture; currency: 'USD' | 'JPY' | 'EUR' | 'GBP' | 'SGD' }) {
  return (
    <>
      <td className="r num nowrap" data-label="次の要求">
        <span>
          {formatPrice(p.callPrice, currency)}
          <span className="cellnote">あと{formatPct(p.dropToCall)}</span>
        </span>
      </td>
      <td className="r num nowrap" data-label="強制売却">
        <span>
          {formatPrice(p.salePrice, currency)}
          <span className="cellnote">あと{formatPct(p.dropToSale)}</span>
        </span>
      </td>
    </>
  );
}
