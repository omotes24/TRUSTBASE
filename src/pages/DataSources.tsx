import { daysBetween, formatDate, formatDateTime } from '../domain/dates';
import { CURRENCY_NAME, FEED_NAME, METHOD_NAME } from '../domain/labels';
import { formatPct } from '../domain/money';
import { byMethod, holdingJPY, staleHoldings } from '../domain/portfolio';
import { CURRENCIES } from '../domain/types';
import { useApp } from '../state/store';
import { InlineBar } from '../ui/charts';
import { PageHead, Section, useDisplay } from '../ui/common';
import { STALE_DAYS, valuationText } from './Assets';

export function DataSources() {
  const { data } = useApp();
  const disp = useDisplay();
  const banks = data.institutions.filter((i) => i.feed !== 'manual');
  const auto = banks.filter((i) => i.feed === 'api' || i.feed === 'swift');
  const oldest = [...banks].sort((a, b) => (a.lastUpdated < b.lastUpdated ? -1 : 1))[0];
  const methods = byMethod(data);
  const stale = staleHoldings(data, STALE_DAYS);

  return (
    <main className="page" id="main" tabIndex={-1}>
      <PageHead
        title="データの出どころ"
        answer={
          <>
            6つの金融機関のうち{auto.length}つは、毎日自動で取り込んでいます。最も古いのは{oldest.name}（{oldest.city}）の
            {formatDate(oldest.lastUpdated.slice(0, 10), { weekday: false })}の明細です。
          </>
        }
      >
        <p className="lede">数字を信じてよいかは、どこから・いつ・どう測ったかで決まります。すべての資産に、評価日と評価の方法を添えています。</p>
      </PageHead>

      <Section title="取り込み元">
        <div className="scroll-x">
          <table className="tbl tbl--rows">
            <thead>
              <tr>
                <th scope="col">取り込み元</th>
                <th scope="col">取り込み方</th>
                <th scope="col">頻度</th>
                <th scope="col">最終更新</th>
                <th scope="col" className="r">
                  資産の数
                </th>
                <th scope="col" className="r">
                  {CURRENCY_NAME[disp.currency]}に換えると
                </th>
                <th scope="col">鮮度</th>
              </tr>
            </thead>
            <tbody>
              {data.institutions.map((i) => {
                const items = data.holdings.filter((h) => h.institution === i.id);
                const value = items.reduce((s, h) => s + holdingJPY(h, data), 0);
                const age = daysBetween(i.lastUpdated.slice(0, 10), data.asOf);
                return (
                  <tr key={i.id}>
                    <th scope="row">
                      {i.name}
                      <span className="cellnote">{i.feed === 'manual' ? i.type : `${i.type}・${i.city}`}</span>
                    </th>
                    <td>{FEED_NAME[i.feed]}</td>
                    <td className="muted">{i.cadence}</td>
                    <td className="num">{formatDateTime(i.lastUpdated)}</td>
                    <td className="r num">{items.length}</td>
                    <td className="r num">{disp.jpy(value)}</td>
                    <td className={age > 3 && i.feed !== 'manual' ? 'is-alert' : 'muted'}>
                      {i.feed === 'manual' ? '資産ごとの評価日による' : age === 0 ? '今日' : `${age}日前`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>

      <div className="panels">
        <Section title="評価の方法" note="時価と残高は毎日変わります。鑑定評価・基準価額・取引価格は、次の評価まで同じ数字のままです。">
          <div className="scroll-x">
<table className="tbl tbl--bars">
            <tbody>
              {methods.map((m) => (
                <tr key={m.method}>
                  <th scope="row">{METHOD_NAME[m.method]}</th>
                  <td className="w-bar">
                    <InlineBar share={m.share} scaleMax={methods[0].share} />
                  </td>
                  <td className="r num">{formatPct(m.share)}</td>
                  <td className="r num muted">{disp.jpy(m.valueJPY)}</td>
                </tr>
              ))}
            </tbody>
          </table>
</div>
        </Section>

        <Section title="使っている為替レート" note={`${formatDateTime(data.asOfTime)}の想定レートです。`}>
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">通貨</th>
                <th scope="col" className="r">
                  1単位あたりの円
                </th>
              </tr>
            </thead>
            <tbody>
              {CURRENCIES.filter((c) => c !== 'JPY').map((c) => (
                <tr key={c}>
                  <th scope="row">{CURRENCY_NAME[c]}</th>
                  <td className="r num">{data.fx[c].toFixed(2)}円</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      </div>

      <Section title={`評価が${STALE_DAYS}日より前の資産`} note="次の鑑定や決算で数字が変わる可能性があります。判断に使うときは、評価日を確かめてください。">
        <div className="scroll-x">
          <table className="tbl tbl--rows">
            <thead>
              <tr>
                <th scope="col">資産</th>
                <th scope="col">評価</th>
                <th scope="col" className="r">
                  経過日数
                </th>
                <th scope="col" className="r">
                  {CURRENCY_NAME[disp.currency]}に換えると
                </th>
              </tr>
            </thead>
            <tbody>
              {stale.map((h) => (
                <tr key={h.id}>
                  <th scope="row">{h.name}</th>
                  <td>{valuationText(h, data)}</td>
                  <td className="r num">{daysBetween(h.valuationDate, data.asOf)}日</td>
                  <td className="r num">{disp.jpy(holdingJPY(h, data))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </main>
  );
}
