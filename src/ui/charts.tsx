import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { addDays, daysBetween, formatDate, formatDateShort } from '../domain/dates';
import type { CurrencyForecast, ForecastPoint } from '../domain/forecast';
import { CERTAINTY_NAME, TIER_NAME } from '../domain/labels';
import { formatMoney, formatPct } from '../domain/money';
import type { Band, Currency, LiquidityTier, SecuredLoan } from '../domain/types';

// ── 共通 ──────────────────────────────────

export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (ref.current) setWidth(ref.current.getBoundingClientRect().width);
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => setWidth(entries[0].contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** 区切りのよい目盛り（自動で決める。軸は必ず 0 を含める） */
export function niceTicks(lo: number, hi: number, count = 4): number[] {
  if (hi - lo < 1e-9) hi = lo + 1;
  const raw = (hi - lo) / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const err = raw / mag;
  const step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag;
  const start = Math.floor(lo / step + 1e-9) * step;
  const end = Math.ceil(hi / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step * 1e-6; v += step) ticks.push(Math.round(v / step) * step);
  return ticks;
}

/** 14px の文字の幅のおおよそ（和文は全角、ほかは半角として数える） */
function textWidth(s: string): number {
  let w = 0;
  for (const ch of s) w += ch.charCodeAt(0) > 0x2e80 ? 14 : 8.4;
  return w;
}

function balanceAt(points: ForecastPoint[], date: string): number {
  let b = points[0].balance;
  for (const p of points) {
    if (p.date <= date) b = p.balance;
    else break;
  }
  return b;
}

function stepPath(points: ForecastPoint[], end: string, x: (d: string) => number, y: (v: number) => number): string {
  let d = `M${x(points[0].date)},${y(points[0].balance)}`;
  for (let i = 1; i < points.length; i++) d += `H${x(points[i].date)}V${y(points[i].balance)}`;
  return `${d}H${x(end)}`;
}

// ── 残高の推移（通貨ごと） ───────────────────────

export function BalanceChart({
  fc,
  baseline,
  start,
  end,
  height = 200,
  title,
}: {
  fc: CurrencyForecast;
  /** 比べるための線（想定を入れる前など） */
  baseline?: CurrencyForecast;
  start: string;
  end: string;
  height?: number;
  title: string;
}) {
  const [ref, measured] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const clip = useId().replace(/:/g, '');
  const c: Currency = fc.currency;

  const width = Math.max(280, measured || 560);
  const days = Math.max(1, daysBetween(start, end));

  const values = [...fc.points.map((p) => p.balance), ...(baseline?.points.map((p) => p.balance) ?? []), fc.buffer, 0];
  const ticks = niceTicks(Math.min(...values), Math.max(...values), 4);
  const tickWidth = Math.max(...ticks.map((t) => textWidth(formatMoney(t, c))));
  const m = { top: 14, right: 18, bottom: 28, left: Math.max(48, Math.ceil(tickWidth) + 14) };
  const iw = width - m.left - m.right;
  const ih = height - m.top - m.bottom;
  const y0 = ticks[0];
  const y1 = ticks[ticks.length - 1];
  const x = (date: string) => m.left + (Math.min(days, Math.max(0, daysBetween(start, date))) / days) * iw;
  const y = (v: number) => m.top + (1 - (v - y0) / (y1 - y0)) * ih;

  const stepDays = days <= 62 ? 7 : 14;
  const xTicks: string[] = [];
  for (let i = 0; i <= days; i += stepDays) xTicks.push(addDays(start, i));

  const main = stepPath(fc.points, end, x, y);
  const base = baseline ? stepPath(baseline.points, end, x, y) : null;
  const yBuf = y(fc.buffer);
  const below = fc.min.balance < fc.buffer - 1e-6;
  const showBaseline = baseline && baseline.points.length !== fc.points.length;
  const showBaselineLine = Boolean(showBaseline);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * width;
    const ratio = Math.min(1, Math.max(0, (px - m.left) / iw));
    setHover(addDays(start, Math.round(ratio * days)));
  };

  // 「安全水準」の文字は、線と重ならない場所（右下→右上→左下→左上）に置く
  const bufLabel = `安全水準 ${formatMoney(fc.buffer, c)}`;
  const bufW = textWidth(bufLabel);
  /** x0〜x1 の範囲で、線（横の段と縦の段差）が top〜bottom の帯を通るか */
  const crosses = (x0: number, x1: number, top: number, bottom: number): boolean => {
    const d0 = addDays(start, Math.floor(((x0 - m.left) / iw) * days));
    const d1 = addDays(start, Math.ceil(((x1 - m.left) / iw) * days));
    for (const pts of [fc.points, ...(showBaselineLine ? [baseline!.points] : [])]) {
      let prev = y(balanceAt(pts, d0));
      if (prev >= top && prev <= bottom) return true;
      for (const p of pts) {
        if (p.date <= d0 || p.date > d1) continue;
        const cur = y(p.balance);
        if (Math.min(prev, cur) <= bottom && Math.max(prev, cur) >= top) return true;
        prev = cur;
      }
    }
    return false;
  };
  const bufCandidates = [
    { x: m.left + iw - bufW, y: yBuf + 18 },
    { x: m.left + iw - bufW, y: yBuf - 7 },
    { x: m.left + 6, y: yBuf + 18 },
    { x: m.left + 6, y: yBuf - 7 },
  ];
  const bufPos =
    bufCandidates.find((p) => p.y + 4 <= m.top + ih && p.y - 14 >= m.top && !crosses(p.x - 4, p.x + bufW + 4, p.y - 16, p.y + 6)) ??
    bufCandidates[3];

  // 今日は、朝の残高と当日の入出金のあとの2点がある
  const hoverFlows = hover ? fc.points.filter((p) => p.date === hover).flatMap((p) => p.flows) : [];
  const hoverX = hover ? x(hover) : 0;
  const minLabel = `最も少ない日 ${formatDateShort(fc.min.date)}　${formatMoney(fc.min.balance, c)}`;
  const minX = x(fc.min.date);
  const minY = y(fc.min.balance);
  // 最も少ない点の下は線が通らないので、余白があれば下に置く
  const showMin = fc.min.date !== start;
  // 最も少ない日の文字も、線を避けて置く（右下→左下→右上→左上）
  const minW = textWidth(minLabel) + 8;
  const minCandidates: { x: number; anchor: 'start' | 'end'; y: number }[] = [
    { x: minX + 8, anchor: 'start', y: minY + 22 },
    { x: minX - 8, anchor: 'end', y: minY + 22 },
    { x: minX + 8, anchor: 'start', y: minY - 10 },
    { x: minX - 8, anchor: 'end', y: minY - 10 },
  ];
  const fits = (p: { x: number; anchor: 'start' | 'end'; y: number }) => {
    const x0 = p.anchor === 'start' ? p.x : p.x - minW;
    return x0 >= m.left && x0 + minW <= m.left + iw && p.y + 4 <= m.top + ih && p.y - 14 >= m.top;
  };
  // 線と重ならない場所がなければ、図の中には書かない（同じ数字は本文と表にある）
  const minPos = minCandidates.find(
    (p) => fits(p) && !crosses(p.anchor === 'start' ? p.x : p.x - minW, p.anchor === 'start' ? p.x + minW : p.x, p.y - 16, p.y + 6),
  );

  return (
    <div className="chart" ref={ref}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title}。最も少ない日は${formatDate(fc.min.date)}で${formatMoney(fc.min.balance, c)}。安全水準は${formatMoney(fc.buffer, c)}。`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <clipPath id={`below-${clip}`}>
            <rect x={m.left - 2} y={yBuf} width={iw + 4} height={Math.max(0, m.top + ih - yBuf + 2)} />
          </clipPath>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line className={t === 0 ? 'axis-zero' : 'grid'} x1={m.left} x2={m.left + iw} y1={y(t)} y2={y(t)} />
            <text className="tick" x={m.left - 8} y={y(t) + 4} textAnchor="end">
              {formatMoney(t, c)}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} className="tick" x={x(t)} y={height - 8} textAnchor="middle">
            {formatDateShort(t)}
          </text>
        ))}
        <line className="buffer" x1={m.left} x2={m.left + iw} y1={yBuf} y2={yBuf} />
        <text className="tick tick--halo" x={bufPos.x} y={bufPos.y} textAnchor="start">
          {bufLabel}
        </text>
        {showBaseline && base ? <path className="line line--base" d={base} /> : null}
        <path className="line" d={main} />
        {below ? <path className="line line--below" d={main} clipPath={`url(#below-${clip})`} /> : null}
        {showMin ? (
          <>
            <circle className={`dot${below ? ' dot--below' : ''}`} cx={minX} cy={minY} r="4.5" />
            {minPos ? (
              <text className="minlabel" x={minPos.x} y={minPos.y} textAnchor={minPos.anchor}>
                {minLabel}
              </text>
            ) : null}
          </>
        ) : null}
        {hover ? <line className="crosshair" x1={hoverX} x2={hoverX} y1={m.top} y2={m.top + ih} /> : null}
      </svg>
      {hover ? (
        <div className="tooltip" style={{ left: Math.min(Math.max(hoverX, 120), width - 120) }} role="status">
          <p className="tooltip__value">{formatMoney(balanceAt(fc.points, hover), c)}</p>
          <p className="tooltip__label">{formatDate(hover)}の残高</p>
          {hoverFlows.map((f) => (
            <p key={f.id} className="tooltip__row">
              <span className="num">{formatMoney(f.amount, c, { signed: true })}</span> {f.label}
              {f.hypothetical
                ? '（想定）'
                : f.requestId && f.category !== 'fx' && f.certainty !== 'confirmed'
                  ? '（承認待ち）'
                  : `（${CERTAINTY_NAME[f.certainty]}）`}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** 表の中の小さな推移 */
export function Sparkline({ fc, start, end, width = 132, height = 30 }: { fc: CurrencyForecast; start: string; end: string; width?: number; height?: number }) {
  const clip = useId().replace(/:/g, '');
  const days = Math.max(1, daysBetween(start, end));
  const values = [...fc.points.map((p) => p.balance), fc.buffer, 0];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = 3;
  const x = (d: string) => pad + (Math.min(days, daysBetween(start, d)) / days) * (width - pad * 2);
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo || 1)) * (height - pad * 2);
  const d = stepPath(fc.points, end, x, y);
  const yBuf = y(fc.buffer);
  const below = fc.min.balance < fc.buffer - 1e-6;
  return (
    <svg className="spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs>
        <clipPath id={`sb-${clip}`}>
          <rect x="0" y={yBuf} width={width} height={Math.max(0, height - yBuf)} />
        </clipPath>
      </defs>
      <line className="buffer" x1={pad} x2={width - pad} y1={yBuf} y2={yBuf} />
      <path className="line" d={d} />
      {below ? <path className="line line--below" d={d} clipPath={`url(#sb-${clip})`} /> : null}
    </svg>
  );
}

// ── 割合の横棒 ─────────────────────────────

/** 表の中の細い横棒。scaleMax は棒の右端が表す割合 */
export function InlineBar({ share, scaleMax = 1, tone = 'navy' }: { share: number; scaleMax?: number; tone?: 'navy' | 'light' }) {
  return (
    <span className="ibar" aria-hidden="true">
      <span className={`ibar__fill ibar__fill--${tone}`} style={{ width: `${Math.min(100, (share / scaleMax) * 100)}%` }} />
    </span>
  );
}

/** 方針の範囲（角かっこの線）と、いまの比率（横棒） */
export function BandBar({ value, after, band, scaleMax }: { value: number; after?: number; band?: Band; scaleMax: number }) {
  const pct = (v: number) => `${Math.min(100, (v / scaleMax) * 100)}%`;
  const out = band ? value > band.max + 1e-9 || value < band.min - 1e-9 : false;
  return (
    <span className="bandbar" aria-hidden="true">
      <span className={`bandbar__fill${out ? ' bandbar__fill--out' : ''}`} style={{ width: pct(value) }} />
      {after !== undefined ? <span className="bandbar__after" style={{ width: pct(after) }} /> : null}
      {band ? <span className="bandbar__band" style={{ left: pct(band.min), width: `calc(${pct(band.max)} - ${pct(band.min)})` }} /> : null}
    </span>
  );
}

// ── 現金にするまでの目安（1本の帯） ─────────────────

const TIER_COLOR: Record<LiquidityTier, string> = {
  today: '#1e2f60',
  week: '#3a5089',
  year: '#5f73a6',
  long: '#8797c0',
  hold: '#a6b3d3',
};

export function LadderBar({ items, format }: { items: { tier: LiquidityTier; valueJPY: number; share: number }[]; format: (jpy: number) => string }) {
  return (
    <figure className="ladder">
      <div className="ladder__bar" role="img" aria-label={items.map((i) => `${TIER_NAME[i.tier]} ${formatPct(i.share)}`).join('、')}>
        {items.map((i) => (
          <span
            key={i.tier}
            className={`ladder__seg ladder__seg--${i.tier}`}
            style={{ flexGrow: i.share, background: TIER_COLOR[i.tier] }}
            title={`${TIER_NAME[i.tier]}：${format(i.valueJPY)}（${formatPct(i.share)}）`}
          >
            {i.share >= 0.06 ? formatPct(i.share, 0) : ''}
          </span>
        ))}
      </div>
      <figcaption className="ladder__legend">
        {items.map((i) => (
          <span key={i.tier} className="ladder__key">
            <span className="ladder__swatch" style={{ background: TIER_COLOR[i.tier] }} />
            <span className="ladder__name">{TIER_NAME[i.tier]}</span>
            <span className="num">{format(i.valueJPY)}</span>
            {i.share < 0.06 ? <span className="muted">（{formatPct(i.share)}）</span> : null}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

// ── 担保の比率（目盛りの上の位置） ─────────────────

export interface GaugeMark {
  value: number;
  label: string;
  /** now：いま（基準を超えていれば朱）／after：返したあと／before：返す前 */
  tone: 'now' | 'after' | 'before';
}

/** 0%から始まる目盛りに、目標・追加担保の基準・強制売却の基準と、いまの比率を置く */
export function LtvGauge({ loan, marks, title }: { loan: SecuredLoan; marks: GaugeMark[]; title: string }) {
  const [ref, measured] = useWidth<HTMLDivElement>();
  const width = Math.max(300, measured || 560);
  const narrow = width < 480;
  const max = Math.max(0.5, loan.saleLtv + 0.05, ...marks.map((mk) => mk.value + 0.04));
  const m = { left: 14, right: 14 };
  const iw = width - m.left - m.right;
  const x = (v: number) => m.left + (Math.min(max, Math.max(0, v)) / max) * iw;
  const axisY = 44;
  const height = axisY + 50;
  const thresholds = [
    { v: loan.targetLtv, label: `目標${formatPct(loan.targetLtv, 0)}`, row: 0 },
    { v: loan.callLtv, label: `${narrow ? '基準' : '追加担保の基準'}${formatPct(loan.callLtv, 0)}`, row: 1 },
    { v: loan.saleLtv, label: `${narrow ? '売却' : '強制売却'}${formatPct(loan.saleLtv, 0)}`, row: 0 },
  ];
  const sorted = [...marks].sort((a, b) => a.value - b.value);
  const over = (v: number) => v > loan.callLtv + 1e-9;
  return (
    <div className="gauge" ref={ref}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title}。${marks.map((mk) => mk.label).join('、')}。`}>
        <line className="gauge__axis" x1={x(0)} x2={x(loan.callLtv)} y1={axisY} y2={axisY} />
        <line className="gauge__axis gauge__axis--over" x1={x(loan.callLtv)} x2={x(max)} y1={axisY} y2={axisY} />
        <line className="gauge__tick" x1={x(0)} x2={x(0)} y1={axisY - 5} y2={axisY + 5} />
        <text className="tick" x={x(0)} y={axisY + 22} textAnchor="start">
          0%
        </text>
        {thresholds.map((t) => (
          <g key={t.label}>
            <line className="gauge__tick" x1={x(t.v)} x2={x(t.v)} y1={axisY - 7} y2={axisY + 7} />
            <text className="tick" x={x(t.v)} y={axisY + 22 + t.row * 18} textAnchor="middle">
              {t.label}
            </text>
          </g>
        ))}
        {sorted.map((mk, i) => {
          // 2つ並ぶときは、左の印の文字を左へ、右の印の文字を右へ出して重ならないようにする
          const anchor = sorted.length === 1 ? 'middle' : i === 0 ? 'end' : 'start';
          const tx = anchor === 'end' ? x(mk.value) + 6 : anchor === 'start' ? x(mk.value) - 6 : x(mk.value);
          return (
            <g key={mk.label}>
              <circle
                className={`gauge__mark gauge__mark--${mk.tone}${mk.tone === 'now' && over(mk.value) ? ' gauge__mark--over' : ''}`}
                cx={x(mk.value)}
                cy={axisY}
                r={mk.tone === 'now' ? 6.5 : 5.5}
              />
              <text className={`gauge__label${mk.tone === 'now' && over(mk.value) ? ' is-alert' : ''}`} x={tx} y={axisY - 15} textAnchor={anchor}>
                {mk.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
