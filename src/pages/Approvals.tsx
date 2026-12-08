import { useState } from 'react';
import { CHECK_NAME, VERDICT_NAME, type Evaluation } from '../domain/approval';
import { formatDate, formatDateTimeW } from '../domain/dates';
import { isApproved, statusOf } from '../domain/forecast';
import { CLASS_NAME, COUNTRY_NAME, CURRENCY_NAME } from '../domain/labels';
import { formatMoney, formatPct } from '../domain/money';
import type { Decision, DecisionStatus } from '../domain/types';
import { href } from '../state/router';
import { openRequests, useApp } from '../state/store';
import { BalanceChart, BandBar, LtvGauge } from '../ui/charts';
import { PERSONA, NEXT_COMMITTEE } from '../data/dataset';
import { PRIVATE_CLASSES } from '../domain/portfolio';
import { CheckMark, DateSeal, PageHead, Section, SquareSeal, useDisplay, Verdict, VerdictMark } from '../ui/common';

const STATUS_NAME: Record<DecisionStatus, string> = {
  pending: '承認待ち',
  approved: '承認',
  approved_with_conditions: '条件付きで承認',
  returned: '差し戻し',
  escalated: '投資委員会に付議',
};

/** 印に入れる短い役割名 */
function sealRole(role: string): string {
  for (const k of ['財務', '運用', '米国', '投資']) if (role.includes(k)) return k;
  return role.slice(0, 3);
}

function when(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function ApprovalList() {
  const { state, data, evaluations, dispatch } = useApp();
  const disp = useDisplay();
  const open = openRequests(data, state.decisions);
  const closed = data.requests.filter((r) => !open.includes(r));
  const okCount = open.filter((r) => evaluations.get(r.id)!.verdict === 'ok').length;
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <main className="page" id="main" tabIndex={-1}>
      <PageHead
        title="承認"
        answer={open.length ? `承認待ち${open.length}件。そのまま承認してよいのは${okCount}件です。` : '承認待ちの案件はありません。'}
      >
        <p className="lede">
          どの案件も、資金・担保・投資方針・権限・支払先・為替の6つの点を自動で確かめています。決裁は本人が行い、起案者・確認者と分けて記録します。銀行への返済は、決裁の前でも必ず出ていくお金として、ほかの案件の判定に数えています。
        </p>
      </PageHead>

      {open.length > 0 ? (
        <Section title="承認待ち">
          <div className="scroll-x">
            <table className="tbl tbl--rows">
              <thead>
                <tr>
                  <th scope="col">判定</th>
                  <th scope="col">件名</th>
                  <th scope="col" className="r">
                    金額
                  </th>
                  <th scope="col" className="r">
                    {CURRENCY_NAME[disp.currency]}に換えると
                  </th>
                  <th scope="col">実行日</th>
                  <th scope="col">決裁期限</th>
                  <th scope="col">起案</th>
                </tr>
              </thead>
              <tbody>
                {open.map((r) => {
                  const e = evaluations.get(r.id)!;
                  const escalated = statusOf(state.decisions, r.id) === 'escalated';
                  return (
                    <tr key={r.id}>
                      <td>
                        <Verdict verdict={e.verdict} label={escalated ? `${data.policy.escalationBody}に付議済み` : undefined} />
                      </td>
                      <th scope="row">
                        <a href={href('approvals', r.id)}>{r.title}</a>
                      </th>
                      <td className="r num">{formatMoney(r.amount, r.currency)}</td>
                      <td className="r num">{disp.local(r.amount, r.currency)}</td>
                      <td>{formatDate(r.date)}</td>
                      <td className={r.deadline <= data.asOf ? 'is-alert nowrap' : 'nowrap'}>{r.deadline <= data.asOf ? '今日' : formatDate(r.deadline)}</td>
                      <td className="muted">
                        {r.requester.name}（{r.requester.role}）
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      ) : null}

      {closed.length > 0 ? (
        <Section title="決裁済み">
          <div className="scroll-x">
            <table className="tbl tbl--rows">
              <thead>
                <tr>
                  <th scope="col">結果</th>
                  <th scope="col">件名</th>
                  <th scope="col" className="r">
                    金額
                  </th>
                  <th scope="col">決裁</th>
                  <th scope="col">コメント・条件</th>
                </tr>
              </thead>
              <tbody>
                {closed.map((r) => {
                  const dcs = state.decisions[r.id]!;
                  return (
                    <tr key={r.id}>
                      <td className={dcs.status === 'returned' ? '' : 'navy'}>{STATUS_NAME[dcs.status]}</td>
                      <th scope="row">
                        <a href={href('approvals', r.id)}>{r.title}</a>
                      </th>
                      <td className="r num">{formatMoney(r.amount, r.currency)}</td>
                      <td className="muted">{when(dcs.at)}</td>
                      <td className="muted">{[dcs.comment, ...(dcs.conditions ?? [])].filter(Boolean).join(' ')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      ) : null}

      <Section title="決裁の記録" note="新しいものが上です。">
        {state.log.length === 0 ? (
          <p className="muted">まだ記録はありません。案件を開いて決裁すると、ここに残ります。</p>
        ) : (
          <ol className="log">
            {state.log.map((l, i) => (
              <li key={`${l.at}-${i}`}>
                <span className="num muted">{when(l.at)}</span>
                <a href={href('approvals', l.requestId)}>{l.requestId}</a>
                <span>{l.action}</span>
                <span className="muted">
                  {PERSONA.name}（{PERSONA.role}）{l.note ? `　${l.note}` : ''}
                </span>
              </li>
            ))}
          </ol>
        )}
        {confirmReset ? (
          <div className="confirm more" role="alertdialog" aria-label="デモを最初の状態に戻す">
            <p>決裁の記録と資金繰りの試算をすべて消して、デモを最初の状態に戻します。</p>
            <div className="buttons">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  dispatch({ type: 'reset' });
                  setConfirmReset(false);
                }}
              >
                最初の状態に戻す
              </button>
              <button type="button" className="btn" onClick={() => setConfirmReset(false)}>
                やめる
              </button>
            </div>
          </div>
        ) : (
          <p className="more">
            <button type="button" className="btn btn--quiet" onClick={() => setConfirmReset(true)}>
              デモを最初の状態に戻す
            </button>
          </p>
        )}
      </Section>
    </main>
  );
}

// ── 稟議書（1件の詳細） ──────────────────────────

type ActionKind = 'approve' | 'approve_cond' | 'escalate' | 'return';

const ACTION: Record<ActionKind, { status: DecisionStatus; label: string; done: string }> = {
  approve: { status: 'approved', label: '承認する', done: '承認' },
  approve_cond: { status: 'approved_with_conditions', label: '条件付きで承認する', done: '条件付きで承認' },
  escalate: { status: 'escalated', label: '投資委員会に付議する', done: '投資委員会に付議' },
  return: { status: 'returned', label: '差し戻す', done: '差し戻し' },
};

export function ApprovalDetail({ id }: { id: string }) {
  const { data, evaluations } = useApp();
  const req = data.requests.find((r) => r.id === id);
  if (!req) {
    return (
      <main className="page" id="main" tabIndex={-1}>
        <PageHead title="案件が見つかりません" answer={`${id} という番号の案件はありません。`} />
        <p>
          <a href={href('approvals')}>承認の一覧に戻る</a>
        </p>
      </main>
    );
  }
  // 決裁のたびに入力欄を初期化するため、key で作り直す
  return <Detail key={id} e={evaluations.get(id)!} />;
}

function Detail({ e }: { e: Evaluation }) {
  const { state, data, dispatch } = useApp();
  const disp = useDisplay();
  const r = e.request;
  const decision: Decision | undefined = state.decisions[r.id];
  const status = statusOf(state.decisions, r.id);
  const [comment, setComment] = useState('');
  const [checked, setChecked] = useState<boolean[]>(() => e.conditions.map(() => false));
  const [confirming, setConfirming] = useState<ActionKind | null>(null);
  const [error, setError] = useState('');

  const primary: ActionKind = e.verdict === 'ok' ? 'approve' : e.verdict === 'conditional' ? 'approve_cond' : 'escalate';
  const allChecked = checked.every(Boolean);

  const start = (kind: ActionKind) => {
    setError('');
    if (kind === 'return' && !comment.trim()) {
      setError('差し戻す理由を書いてください。起案者に届きます。');
      return;
    }
    if (kind === 'approve_cond' && !allChecked) {
      setError('すべての条件を確かめてから、条件付きで承認してください。');
      return;
    }
    setConfirming(kind);
  };

  const commit = (kind: ActionKind) => {
    const a = ACTION[kind];
    dispatch({
      type: 'decide',
      requestId: r.id,
      action: a.done,
      decision: {
        status: a.status,
        at: new Date().toISOString(),
        comment: comment.trim() || undefined,
        conditions: kind === 'approve_cond' ? e.conditions : undefined,
        fundingFlows: kind === 'approve_cond' ? e.fundingFlows : undefined,
      },
    });
    setConfirming(null);
  };

  const confirmText: Record<ActionKind, string> = {
    approve: `承認すると、${formatDate(r.date)}に${formatMoney(r.amount, r.currency)}を${r.payee.name}へ支払う指図が出ます。`,
    approve_cond: `条件付きで承認すると、条件を記録し、手当て（両替）の予定を資金繰りに入れます。支払いは${formatDate(r.date)}です。`,
    escalate: `${data.policy.escalationBody}（次回は${formatDate(NEXT_COMMITTEE)}）の議題に入れます。決議が出るまで、支払いは行いません。`,
    return: `起案者（${r.requester.name}）に差し戻します。支払いは行いません。`,
  };

  const fcEnd = e.horizonEnd;
  const impact = e.impact;

  return (
    <main className="page page--doc" id="main" tabIndex={-1}>
      <p className="crumbs">
        <a href={href('approvals')}>承認</a>
        <span aria-hidden="true">　／　</span>
        <span>{r.id}</span>
      </p>

      <header className="doc__head">
        <div className="doc__title">
          <p className="muted">
            稟議 {r.id}　{r.kind === 'investment' ? '投資' : '支払い'}　起案 {formatDate(r.requestedAt)}　決裁期限 {formatDate(r.deadline)}
          </p>
          {r.deadlineAt ? (
            <p className="is-alert">
              銀行の期限：東京{formatDateTimeW(r.deadlineAt.tokyo)}（ニューヨーク{formatDateTimeW(r.deadlineAt.ny)}）
            </p>
          ) : null}
          <h1 className="pagehead__title">{r.title}</h1>
          <p className="doc__amount">
            <span className="doc__money">{formatMoney(r.amount, r.currency)}</span>
            <span className="muted">
              {r.currency === 'JPY' ? '' : `円に換えて${formatMoney(e.amountJPY, 'JPY')}`}
              {disp.currency !== 'JPY' && disp.currency !== r.currency ? `、${disp.local(r.amount, r.currency)}` : ''}
            </span>
          </p>
        </div>
        <table className="stamps" aria-label="決裁欄">
          <thead>
            <tr>
              <th scope="col">起案</th>
              <th scope="col">確認</th>
              <th scope="col">決裁</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <DateSeal role={sealRole(r.requester.role)} date={r.requestedAt} name={r.requester.name} size={52} faint />
              </td>
              <td>
                <DateSeal role={sealRole(r.reviewer.role)} date={r.requestedAt} name={r.reviewer.name} size={52} faint />
              </td>
              <td className="stamps__final">
                {decision && isApproved(status) ? (
                  <DateSeal role={PERSONA.role} date={decision.at ?? ''} name={PERSONA.seal} size={64} stamped />
                ) : status === 'escalated' ? (
                  <span className="stamps__text">
                    <SquareSeal size={28} text={data.policy.escalationSeal} />
                    <span>{data.policy.escalationBody}へ</span>
                  </span>
                ) : status === 'returned' ? (
                  <span className="stamps__text">差し戻し</span>
                ) : (
                  <span className="stamps__empty">未決裁</span>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </header>

      <section className="judgement" aria-label="判定">
        <div className="judgement__head">
          <VerdictMark verdict={e.verdict} size={28} />
          <p className={`answer answer--${e.verdict}`}>{e.headline}</p>
          <span className="visually-hidden">判定：{VERDICT_NAME[e.verdict]}</span>
        </div>
        <p>{e.reason}</p>
        {e.conditions.length > 0 ? (
          <ul className="conditions">
            {e.conditions.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        ) : null}
        {e.alternatives.length > 0 ? (
          <>
            <p className="label">代わりの案</p>
            <ul className="conditions">
              {e.alternatives.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </>
        ) : null}
      </section>

      <div className="doc__grid">
        <div>
          <Section title={`${e.checks.length}つの点`}>
            <ul className="checks">
              {e.checks.map((c) => (
                <li key={c.key} className="checks__item">
                  <CheckMark status={c.status} />
                  <div>
                    <p className="checks__name">{CHECK_NAME[c.key]}</p>
                    <p>{c.summary}</p>
                    {c.details.map((dt) => (
                      <p key={dt} className="muted">
                        {dt}
                      </p>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="内容">
            <dl className="facts">
              <dt>実行日</dt>
              <dd>{formatDate(r.date, { year: true })}</dd>
              <dt>支払先</dt>
              <dd>
                {r.payee.name}
                <span className="muted">
                  （{r.payee.bank}、{r.payee.account}）
                </span>
              </dd>
              <dt>目的</dt>
              <dd>{r.purpose}</dd>
              {r.assetClass ? (
                <>
                  <dt>増える資産</dt>
                  <dd>
                    {CLASS_NAME[r.assetClass]}
                    {r.country ? `（${COUNTRY_NAME[r.country]}）` : ''}
                  </dd>
                </>
              ) : null}
              <dt>添付</dt>
              <dd>{r.attachments.join('、')}</dd>
            </dl>
          </Section>
        </div>

        <div>
          {e.collateral && (r.cureOf || e.collateral.statusBefore !== 'ok') ? (
            <Section title="担保への影響" note="担保の比率（借入 ÷ 担保の株の価値）。">
              <LtvGauge
                loan={e.collateral.loan}
                marks={
                  r.cureOf
                    ? [
                        { value: e.collateral.before, label: `いま ${formatPct(e.collateral.before)}`, tone: status === 'pending' ? 'now' : 'before' },
                        { value: e.collateral.after, label: `返したあと ${formatPct(e.collateral.after)}`, tone: status === 'pending' ? 'after' : 'now' },
                      ]
                    : [{ value: e.collateral.before, label: `いま ${formatPct(e.collateral.before)}`, tone: 'now' }]
                }
                title="担保の比率"
              />
            </Section>
          ) : null}

          <Section
            title="資金への影響"
            note={`保守的な見方（見込みの入金は数えない）で、${formatDate(fcEnd, { weekday: false })}まで。${
              e.assumedCures.length ? `銀行への返済（${e.assumedCures.map((c) => c.id).join('、')}）とその手当てを実行する前提です。` : ''
            }`}
          >
            <BalanceChart
              fc={e.forecastWith}
              baseline={e.forecastWithout}
              start={data.asOf}
              end={fcEnd}
              height={250}
              title={`${CURRENCY_NAME[r.currency]}の残高（この案件を実行した場合）`}
            />
            <p className="legend">
              <span className="key-line key-line--navy">実行した場合</span>
              <span className="key-line key-line--gray">実行しない場合</span>
              {e.forecastWith.shortfall > 0 ? <span className="key-line key-line--red">安全水準を下回る部分</span> : null}
            </p>
          </Section>

          <Section title="投資方針への影響">
            {impact.assetClass && impact.band ? (
              <div className="impact">
                <p className="impact__name">{CLASS_NAME[impact.assetClass]}の割合</p>
                <BandBar value={impact.classBefore!} after={impact.classAfter} band={impact.band} scaleMax={Math.max(0.45, impact.band.max * 1.3)} />
                <p className="muted num">
                  いま {formatPct(impact.classBefore!)}　実行後 {formatPct(impact.classAfter!)}　方針の範囲{' '}
                  {impact.band.min > 0 ? `${(impact.band.min * 100).toFixed(0)}〜${formatPct(impact.band.max, 0)}` : `${formatPct(impact.band.max, 0)}以下`}
                </p>
              </div>
            ) : null}
            {impact.assetClass && PRIVATE_CLASSES.includes(impact.assetClass) ? (
              <div className="impact">
                <p className="impact__name">非公開資産（未払込みの約束を含む）の割合</p>
                <BandBar value={impact.privateBefore} after={impact.privateAfter} band={{ min: 0, max: impact.privateCap }} scaleMax={0.2} />
                <p className={`num ${impact.privateAfter > impact.privateCap ? 'is-alert' : 'muted'}`}>
                  いま {formatPct(impact.privateBefore)}　実行後 {formatPct(impact.privateAfter)}　上限 {formatPct(impact.privateCap, 0)}
                </p>
              </div>
            ) : null}
            {impact.budgetLeftAfter !== undefined && r.budget ? (
              <div className="impact">
                <p className="impact__name">{r.budget.label}の使い方</p>
                <BandBar
                  value={r.budget.usedBefore / r.budget.total}
                  after={(r.budget.usedBefore + r.amount) / r.budget.total}
                  band={{ min: 0, max: 1 }}
                  scaleMax={1.15}
                />
                <p className="muted num">
                  {formatMoney(r.budget.total, r.currency)}のうち、これまで{formatMoney(r.budget.usedBefore, r.currency)}。この支払いのあとの残りは
                  {formatMoney(impact.budgetLeftAfter, r.currency)}。
                </p>
              </div>
            ) : null}
            {!impact.assetClass && impact.budgetLeftAfter === undefined ? <p>{e.checks.find((c) => c.key === 'policy')?.summary}</p> : null}
            {impact.assetClass || impact.budgetLeftAfter !== undefined ? (
              <p className="legend">
                <span className="key-line key-line--navy">いま</span>
                <span className="key-line key-line--light">実行後</span>
                <span className="key-bracket">{impact.assetClass ? '方針の範囲' : '予算'}</span>
              </p>
            ) : null}
          </Section>
        </div>
      </div>

      <Section title="決裁" id="decide">
        {status === 'pending' ? (
          <div className="decide">
            {e.verdict === 'conditional' ? (
              <fieldset className="decide__conds">
                <legend>条件を確かめた</legend>
                {e.conditions.map((c, i) => (
                  <label key={c} className="toggle">
                    <input
                      type="checkbox"
                      checked={checked[i]}
                      onChange={(ev) => setChecked((prev) => prev.map((v, j) => (j === i ? ev.target.checked : v)))}
                    />
                    <span>{c}</span>
                  </label>
                ))}
              </fieldset>
            ) : null}
            {e.verdict === 'council' ? (
              <p>本人の決裁では承認できません。{data.policy.escalationBody}に付議するか、起案者に差し戻してください。</p>
            ) : null}
            <label className="field">
              <span className="field__label">コメント（差し戻すときは必須）</span>
              <textarea value={comment} onChange={(ev) => setComment(ev.target.value)} rows={3} />
            </label>
            {error ? (
              <p className="is-alert" role="alert">
                {error}
              </p>
            ) : null}
            {confirming ? (
              <div className="confirm" role="alertdialog" aria-label="決裁の確認">
                <p>{confirmText[confirming]}</p>
                <div className="buttons">
                  <button type="button" className="btn btn--primary" onClick={() => commit(confirming)}>
                    {ACTION[confirming].label}
                  </button>
                  <button type="button" className="btn" onClick={() => setConfirming(null)}>
                    やめる
                  </button>
                </div>
              </div>
            ) : (
              <div className="buttons">
                <button type="button" className="btn btn--primary" onClick={() => start(primary)} aria-disabled={primary === 'approve_cond' && !allChecked}>
                  {ACTION[primary].label}
                </button>
                <button type="button" className="btn" onClick={() => start('return')}>
                  差し戻す
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="decide decide--done">
            <p className="answer">
              {when(decision?.at)}に{STATUS_NAME[status]}しました。
            </p>
            {decision?.conditions?.length ? (
              <ul className="conditions">
                {decision.conditions.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            ) : null}
            {decision?.comment ? <p>コメント：{decision.comment}</p> : null}
            {isApproved(status) ? (
              <p className="muted">
                この支払いは、資金繰りの計算に確定した出金として入りました。
                {r.cureOf ? '担保の比率も、返したあとの値で計算し直しています。' : ''}
              </p>
            ) : null}
            <div className="buttons">
              {status === 'escalated' ? (
                <button type="button" className="btn" onClick={() => dispatch({ type: 'undo', requestId: r.id })}>
                  付議を取り消す
                </button>
              ) : (
                <button type="button" className="btn btn--quiet" onClick={() => dispatch({ type: 'undo', requestId: r.id })}>
                  決裁を取り消す（デモ用）
                </button>
              )}
            </div>
          </div>
        )}
      </Section>
    </main>
  );
}
