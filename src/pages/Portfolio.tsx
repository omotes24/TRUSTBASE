import { addDays } from '../domain/dates';
import { selectFlows } from '../domain/forecast';
import { CLASS_NAME, COUNTRY_NAME, CURRENCY_NAME } from '../domain/labels';
import { formatPct, toJPY } from '../domain/money';
import { byClass, byCountry, byCurrency, byHolder, foreignNetJPY, holderOf, privateExposure, topExposures, totals } from '../domain/portfolio';
import type { Band } from '../domain/types';
import { CURRENCIES } from '../domain/types';
import { useApp } from '../state/store';
import { BandBar, InlineBar } from '../ui/charts';
import { PageHead, Section, useDisplay } from '../ui/common';

function bandText(b: Band): string {
  return b.min > 0 ? `${(b.min * 100).toFixed(0)}〜${formatPct(b.max, 0)}` : `${formatPct(b.max, 0)}以下`;
}

function bandState(v: number, b: Band): { text: string; alert: boolean } {
  if (v > b.max + 1e-9) return { text: '上限を超えている', alert: true };
  if (v < b.min - 1e-9) return { text: '下限を割っている', alert: true };
  if (b.max - v < 0.02) return { text: '上限に近い', alert: true };
  return { text: '範囲内', alert: false };
}

export function Portfolio() {
  const { state, data } = useApp();
  const disp = useDisplay();
  const t = totals(data);
  const classes = byClass(data);
  const countries = byCountry(data);
  const currencies = byCurrency(data);
  const holders = byHolder(data);
  const priv = privateExposure(data);
  const top = topExposures(data, 5);
  const p = data.policy;

  const own = classes.find((g) => g.key === 'own_company')!;
  const ownBand = p.bands.own_company;

  // 今後90日の支払い（承認待ちを除く）を通貨ごとに
  const flows = selectFlows(data, state.decisions, {
    horizonEnd: addDays(data.asOf, 90),
    includePending: false,
    conservative: true,
    callStress: false,
    inflowDelay: false,
    extra: [],
  });
  const payJPY = Object.fromEntries(CURRENCIES.map((c) => [c, 0])) as Record<string, number>;
  for (const f of flows) if (f.amount < 0) payJPY[f.currency] += toJPY(-f.amount, f.currency, data.fx);
  const payTotal = Object.values(payJPY).reduce((s, v) => s + v, 0);
  // 資産の割合に比べて、支払いの割合がいちばん大きい通貨（手元が薄くなりやすい）
  const mismatch = currencies
    .map((g) => ({ c: g.key, asset: g.share, pay: payJPY[g.key] / payTotal }))
    .filter((x) => x.pay >= 0.03 && x.pay > x.asset * 1.5)
    .sort((a, b) => b.pay / b.asset - a.pay / a.asset)[0];
  const topCurrency = currencies.slice().sort((a, b) => b.share - a.share)[0];

  const self = holders.find((g) => g.key === 'self');
  const restricted = holders.filter((g) => !holderOf(data, g.key).usableByOffice);
  const restrictedShare = restricted.reduce((s, g) => s + g.share, 0);
  const jp = countries.find((g) => g.key === 'JP');
  const abroad = countries.filter((g) => g.key !== 'JP');
  const maxClass = Math.max(0.45, ...classes.map((g) => Math.max(g.share, p.bands[g.key].max))) * 1.05;
  const othersOut = classes.filter((g) => g.key !== 'own_company' && bandState(g.share, p.bands[g.key]).text !== '範囲内' && bandState(g.share, p.bands[g.key]).text !== '上限に近い');

  return (
    <main className="page" id="main" tabIndex={-1}>
      <PageHead
        title="内訳"
        answer={
          <>
            最も大きいのは自社株で、総資産の{formatPct(own.share)}です。方針の上限（{formatPct(ownBand.max, 0)}）に近く、株価が10%動くと、総資産は約{disp.jpy(own.valueJPY * 0.1)}動きます。
          </>
        }
      >
        <p className="lede">資産の種類・国・通貨・保有者の4つの切り口で、バランスが方針どおりかを確かめます。割合はすべて総資産{disp.jpy(t.assetsJPY)}に対するものです。</p>
      </PageHead>

      <div className="panels">
        <Section
          title="資産の種類"
          note={`自社株は${ownBand.note ?? '方針の範囲に収める'}目標です。${
            othersOut.length === 0
              ? 'それ以外の種類は、方針の範囲に収まっています。'
              : `${othersOut.map((g) => CLASS_NAME[g.key]).join('、')}が方針の範囲を外れています。`
          }`}
        >
          <div className="scroll-x">
<table className="tbl tbl--bars">
            <thead>
              <tr>
                <th scope="col">種類</th>
                <th scope="col">割合と方針の範囲</th>
                <th scope="col" className="r">
                  割合
                </th>
                <th scope="col">方針の範囲</th>
              </tr>
            </thead>
            <tbody>
              {classes.map((g) => {
                const band = p.bands[g.key];
                const st = bandState(g.share, band);
                return (
                  <tr key={g.key}>
                    <th scope="row" className="nowrap">
                      {CLASS_NAME[g.key]}
                      <span className="cellnote num">{disp.jpy(g.valueJPY)}</span>
                    </th>
                    <td className="w-bar">
                      <BandBar value={g.share} band={band} scaleMax={maxClass} />
                    </td>
                    <td className="r num">{formatPct(g.share)}</td>
                    <td className={`nowrap ${st.alert ? 'is-alert' : 'muted'}`}>
                      {bandText(band)}
                      <span className="cellnote">{st.text}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
</div>
          <p className="legend">
            <span className="key-line key-line--navy">いまの割合</span>
            <span className="key-bracket">方針の範囲</span>
          </p>
        </Section>

        <Section
          title="国"
          note={`最も多いのは${COUNTRY_NAME[countries[0].key]}で${formatPct(countries[0].share)}（自社株を含む）。日本の外にある資産は${formatPct(
            abroad.reduce((s, g) => s + g.share, 0),
          )}、日本は${formatPct(jp?.share ?? 0)}です。`}
        >
          <div className="scroll-x">
<table className="tbl tbl--bars">
            <tbody>
              {countries.map((g) => (
                <tr key={g.key}>
                  <th scope="row" className="nowrap">
                    {COUNTRY_NAME[g.key]}
                  </th>
                  <td className="w-bar">
                    <InlineBar share={g.share} scaleMax={countries[0].share} />
                  </td>
                  <td className="r num">{formatPct(g.share)}</td>
                  <td className="r num muted">{disp.jpy(g.valueJPY)}</td>
                </tr>
              ))}
            </tbody>
          </table>
</div>
        </Section>

        <Section
          title="通貨（資産と支払い）"
          note={
            mismatch
              ? `${CURRENCY_NAME[mismatch.c]}は資産の${formatPct(mismatch.asset)}しかないのに、今後90日の支払いの${formatPct(mismatch.pay)}を占めます。`
              : `${CURRENCY_NAME[topCurrency.key]}が資産の${formatPct(topCurrency.share)}を占めます。支払いの通貨は、資産の通貨とおおむね釣り合っています。`
          }
        >
          <div className="scroll-x">
<table className="tbl tbl--bars">
            <thead>
              <tr>
                <th scope="col">通貨</th>
                <th scope="col">資産と、今後90日の支払い</th>
                <th scope="col" className="r">
                  資産
                </th>
                <th scope="col" className="r">
                  支払い
                </th>
              </tr>
            </thead>
            <tbody>
              {currencies.map((g) => (
                <tr key={g.key}>
                  <th scope="row" className="nowrap">
                    {CURRENCY_NAME[g.key]}
                  </th>
                  <td className="w-bar">
                    <span className="pair">
                      <InlineBar share={g.share} scaleMax={1} />
                      <InlineBar share={payJPY[g.key] / payTotal} scaleMax={1} tone="light" />
                    </span>
                  </td>
                  <td className="r num">{formatPct(g.share)}</td>
                  <td className="r num">{formatPct(payJPY[g.key] / payTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
</div>
          <p className="legend">
            <span className="key-line key-line--navy">資産</span>
            <span className="key-line key-line--light">今後90日の支払い（銀行への返済を含み、ほかの承認待ちを除く）</span>
          </p>
          <p>
            外貨がそろって10%安くなると（円高）、円に換えた純資産は約{disp.jpy(foreignNetJPY(data) * 0.1)}減ります。
          </p>
        </Section>

        <Section
          title="保有者"
          note={`本人の名義が${formatPct(self?.share ?? 0)}（自社株を含む）。${restricted
            .map((g) => holderOf(data, g.key).short)
            .join('と')}の${formatPct(restrictedShare)}は使いみちが決まっていて、本人の判断では動かせません。`}
        >
          <div className="scroll-x">
<table className="tbl tbl--bars">
            <tbody>
              {holders.map((g) => (
                <tr key={g.key}>
                  <th scope="row" className="nowrap">
                    {holderOf(data, g.key).short}
                  </th>
                  <td className="w-bar">
                    <InlineBar share={g.share} scaleMax={holders[0].share} />
                  </td>
                  <td className="r num">{formatPct(g.share)}</td>
                  <td className="r num muted">{disp.jpy(g.valueJPY)}</td>
                </tr>
              ))}
            </tbody>
          </table>
</div>
        </Section>
      </div>

      <div className="panels">
        <Section
          title="非公開資産"
          note="ファンド・非上場会社・美術品は、売りたいときに売れません。まだ払い込んでいない約束も、いずれ現金が出ていくので合わせて数えます。"
        >
          <div className="impact">
            <BandBar value={priv.share} band={{ min: 0, max: p.privateCap }} scaleMax={0.2} />
            <p className={`num ${priv.share > p.privateCap - 0.005 ? 'is-alert' : ''}`}>
              {formatPct(priv.share)}（上限{formatPct(p.privateCap, 0)}）
            </p>
          </div>
          <dl className="facts facts--compact">
            <dt>投資している額</dt>
            <dd className="num">{disp.jpy(priv.investedJPY)}</dd>
            <dt>未払込みの約束</dt>
            <dd className="num">{disp.jpy(priv.uncalledJPY)}</dd>
            <dt>あと増やせる額</dt>
            <dd className="num">{disp.jpy(Math.max(0, p.privateCap * t.assetsJPY - priv.totalJPY))}</dd>
          </dl>
        </Section>

        <Section title="大きい資産の上位5つ" note={`上位5つで総資産の${formatPct(top.reduce((s, x) => s + x.share, 0))}を占めます。`}>
          <div className="scroll-x">
<table className="tbl tbl--bars">
            <tbody>
              {top.map((x) => (
                <tr key={x.name}>
                  <th scope="row">{x.name}</th>
                  <td className="w-bar">
                    <InlineBar share={x.share} scaleMax={top[0].share} />
                  </td>
                  <td className="r num">{formatPct(x.share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
</div>
        </Section>
      </div>
    </main>
  );
}
