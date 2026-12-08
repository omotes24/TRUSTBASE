import { useState } from 'react';
import { daysBetween, formatDate, parseDate } from '../domain/dates';
import { CLASS_NAME, CLASS_SHORT, COUNTRY_NAME, CURRENCY_NAME, METHOD_NAME, METHOD_SHORT, TIER_NAME } from '../domain/labels';
import { formatMoney, formatPct, toJPY } from '../domain/money';
import { byClass, byCountry, byHolder, byInstitution, cellKey, holderOf, holdingJPY, ladder, matrix, totals, type Group } from '../domain/portfolio';
import type { Dataset, Holding } from '../domain/types';
import { useApp } from '../state/store';
import { LadderBar } from '../ui/charts';
import { PageHead, Section, Segmented, useDisplay } from '../ui/common';

type GroupKey = 'country' | 'class' | 'holder' | 'institution';

export const STALE_DAYS = 180;

export function valuationText(h: Holding, d: Dataset, short = false): string {
  const sameYear = parseDate(h.valuationDate).getUTCFullYear() === parseDate(d.asOf).getUTCFullYear();
  const date = parseDate(h.valuationDate);
  const md = `${date.getUTCMonth() + 1}/${date.getUTCDate()}`;
  if (short) return `${METHOD_SHORT[h.method]} ${sameYear ? md : `${date.getUTCFullYear()}/${md}`}`;
  return `${METHOD_NAME[h.method]}　${formatDate(h.valuationDate, { weekday: false, year: !sameYear })}`;
}

export function isStale(h: Holding, d: Dataset): boolean {
  return daysBetween(h.valuationDate, d.asOf) > STALE_DAYS;
}

export function Assets() {
  const { data } = useApp();
  const disp = useDisplay();
  const [groupKey, setGroupKey] = useState<GroupKey>('country');
  const t = totals(data);
  const mx = matrix(data);
  const lad = ladder(data);
  const maxCell = Math.max(...[...mx.cells.values()].map((c) => c.valueJPY));

  const groups: Group<string>[] =
    groupKey === 'country' ? byCountry(data) : groupKey === 'class' ? byClass(data) : groupKey === 'holder' ? byHolder(data) : byInstitution(data);
  const groupName = (k: string) =>
    groupKey === 'country'
      ? COUNTRY_NAME[k as keyof typeof COUNTRY_NAME]
      : groupKey === 'class'
        ? CLASS_NAME[k as keyof typeof CLASS_NAME]
        : groupKey === 'holder'
          ? holderOf(data, k as never).name
          : institutionLabel(data, k);

  const stale = data.holdings.filter((h) => isStale(h, data));
  const holdTier = lad.find((l) => l.tier === 'hold')!;

  return (
    <main className="page" id="main" tabIndex={-1}>
      <PageHead
        title="全資産"
        answer={
          <>
            総資産は{disp.jpy(t.assetsJPY)}、借入を引いた純資産は{disp.jpy(t.netJPY)}です。
          </>
        }
      >
        <p className="lede">
          {data.institutions.filter((i) => i.feed !== 'manual').length}つの金融機関と直接保有（不動産・非上場株式・美術品）の{data.holdings.length}の資産を、
          {new Set(data.holdings.map((h) => h.country)).size}つの国と地域、{new Set(data.holdings.map((h) => h.currency)).size}つの通貨、
          {data.holders.length}つの名義（本人・法人・財団・信託）の分まとめ、想定の為替レートで{CURRENCY_NAME[disp.currency]}に換えて合わせています。
        </p>
      </PageHead>

      <Section title="どこに、何があるか" note="国と資産の種類で並べています。円の大きさと数字は、総資産に対する割合です。">
        <div className="scroll-x">
          <table className="matrix">
            <thead>
              <tr>
                <th scope="col" className="matrix__corner">
                  国
                </th>
                {mx.classes.map((c) => (
                  <th scope="col" key={c}>
                    {CLASS_SHORT[c]}
                  </th>
                ))}
                <th scope="col" className="r">
                  国の合計
                </th>
              </tr>
            </thead>
            <tbody>
              {mx.countries.map((country) => (
                <tr key={country}>
                  <th scope="row">{COUNTRY_NAME[country]}</th>
                  {mx.classes.map((c) => {
                    const cell = mx.cells.get(cellKey(country, c));
                    if (!cell) return <td key={c} className="matrix__empty" />;
                    const size = 6 + 26 * Math.sqrt(cell.valueJPY / maxCell);
                    const title = cell.items.map((h) => `${h.name}　${formatMoney(h.value, h.currency)}`).join('\n');
                    return (
                      <td key={c} title={title}>
                        <span className="bubble" style={{ width: size, height: size }} aria-hidden="true" />
                        <span className="num">{formatPct(cell.valueJPY / mx.total)}</span>
                      </td>
                    );
                  })}
                  <td className="r num">
                    {disp.jpy(mx.rowTotal.get(country)!)}
                    <span className="muted">（{formatPct(mx.rowTotal.get(country)! / mx.total)}）</span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">種類の合計</th>
                {mx.classes.map((c) => (
                  <td key={c} className="num">
                    {formatPct(mx.colTotal.get(c)! / mx.total)}
                  </td>
                ))}
                <td className="r num">{disp.jpy(mx.total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Section>

      <Section
        title="すぐ現金にできるか"
        note={`資産全体を、現金にするまでの目安で分けています。${formatPct(holdTier.share)}は自社株と住まいで、売却しない前提です。`}
      >
        <LadderBar items={lad} format={(v) => disp.jpy(v)} />
      </Section>

      <Section title="資産の明細" note={stale.length ? `評価日が${STALE_DAYS}日より前のものが${stale.length}件あります（「古い」の印）。` : undefined}>
        <Segmented<GroupKey>
          label="まとめ方"
          value={groupKey}
          onChange={setGroupKey}
          options={[
            { value: 'country', label: '国' },
            { value: 'class', label: '種類' },
            { value: 'holder', label: '保有者' },
            { value: 'institution', label: '金融機関' },
          ]}
        />
        <div className="scroll-x">
          <table className="tbl tbl--ledger">
            <thead>
              <tr>
                <th scope="col">資産</th>
                {groupKey !== 'class' ? <th scope="col">種類</th> : null}
                {groupKey !== 'country' ? <th scope="col">国</th> : null}
                {groupKey !== 'holder' ? <th scope="col">保有者</th> : null}
                {groupKey !== 'institution' ? <th scope="col">金融機関</th> : null}
                <th scope="col" className="r">
                  現地通貨の額
                </th>
                <th scope="col" className="r">
                  {CURRENCY_NAME[disp.currency]}に換えると
                </th>
                <th scope="col" className="r">
                  割合
                </th>
                <th scope="col">換金まで</th>
                <th scope="col">評価</th>
              </tr>
            </thead>
            {groups.map((g) => (
              <tbody key={g.key}>
                <tr className="group">
                  <th scope="rowgroup" colSpan={5}>
                    {groupName(g.key)}
                  </th>
                  <td className="r num">{disp.jpy(g.valueJPY)}</td>
                  <td className="r num">{formatPct(g.share)}</td>
                  <td colSpan={2} />
                </tr>
                {g.items
                  .slice()
                  .sort((a, b) => holdingJPY(b, data) - holdingJPY(a, data))
                  .map((h) => (
                    <tr key={h.id}>
                      <th scope="row">
                        {h.name}
                        {h.note ? <span className="cellnote">{h.note}</span> : null}
                      </th>
                      {groupKey !== 'class' ? <td className="nowrap">{CLASS_SHORT[h.assetClass]}</td> : null}
                      {groupKey !== 'country' ? <td className="nowrap">{COUNTRY_NAME[h.country]}</td> : null}
                      {groupKey !== 'holder' ? <td className="nowrap">{holderOf(data, h.holder).short}</td> : null}
                      {groupKey !== 'institution' ? <td className="nowrap">{institutionLabel(data, h.institution)}</td> : null}
                      <td className="r num">{formatMoney(h.value, h.currency)}</td>
                      <td className="r num">{disp.jpy(holdingJPY(h, data))}</td>
                      <td className="r num">{formatPct(holdingJPY(h, data) / t.assetsJPY)}</td>
                      <td className="nowrap">{TIER_NAME[h.liquidity]}</td>
                      <td className={`nowrap ${isStale(h, data) ? 'is-alert' : 'muted'}`}>
                        {valuationText(h, data, true)}
                        {isStale(h, data) ? '　古い' : ''}
                      </td>
                    </tr>
                  ))}
              </tbody>
            ))}
          </table>
        </div>
      </Section>

      <Section title="借入" note={`借入の合計は${disp.jpy(t.liabilitiesJPY)}で、総資産の${formatPct(t.liabilitiesJPY / t.assetsJPY)}です。`}>
        <div className="scroll-x">
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">借入</th>
                <th scope="col">金融機関</th>
                <th scope="col" className="r">
                  残高
                </th>
                <th scope="col" className="r">
                  {CURRENCY_NAME[disp.currency]}に換えると
                </th>
                <th scope="col" className="r">
                  金利
                </th>
                <th scope="col">返済期限</th>
              </tr>
            </thead>
            <tbody>
              {data.liabilities.map((l) => (
                <tr key={l.id}>
                  <th scope="row">{l.name}</th>
                  <td>{institutionLabel(data, l.institution)}</td>
                  <td className="r num">{formatMoney(l.balance, l.currency)}</td>
                  <td className="r num">{disp.local(l.balance, l.currency)}</td>
                  <td className="r num">{formatPct(l.rate)}</td>
                  <td>{formatDate(l.maturity, { weekday: false, year: true })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.creditLines.map((cl) => (
          <p key={cl.id} className="muted">
            ほかに、{institutionLabel(data, cl.institution)}の{cl.name}が{formatMoney(cl.limit - cl.drawn, cl.currency)}（
            {disp.jpy(toJPY(cl.limit - cl.drawn, cl.currency, data.fx))}、年{formatPct(cl.rate)}）あり、いまは使っていません。
          </p>
        ))}
      </Section>
    </main>
  );
}

export function institutionLabel(d: Dataset, id: string): string {
  return d.institutions.find((x) => x.id === id)?.name ?? id;
}
