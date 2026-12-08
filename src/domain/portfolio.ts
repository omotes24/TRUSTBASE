// 資産の集計：合計、切り口ごとの内訳、すぐ使えるお金（Q1）、方針に関わる比率。

import { daysBetween } from './dates';
import { CLASS_ORDER, TIER_ORDER } from './labels';
import { toJPY } from './money';
import type {
  AssetClass,
  CountryCode,
  Currency,
  Dataset,
  Holder,
  HolderId,
  Holding,
  LiquidityTier,
  ValuationMethod,
} from './types';
import { CURRENCIES } from './types';

export function holdingJPY(h: Holding, d: Dataset): number {
  return toJPY(h.value, h.currency, d.fx);
}

export function holderOf(d: Dataset, id: HolderId): Holder {
  const h = d.holders.find((x) => x.id === id);
  if (!h) throw new Error(`unknown holder ${id}`);
  return h;
}

export interface Totals {
  assetsJPY: number;
  liabilitiesJPY: number;
  netJPY: number;
}

export function totals(d: Dataset): Totals {
  const assetsJPY = d.holdings.reduce((s, h) => s + holdingJPY(h, d), 0);
  const liabilitiesJPY = d.liabilities.reduce((s, l) => s + toJPY(l.balance, l.currency, d.fx), 0);
  return { assetsJPY, liabilitiesJPY, netJPY: assetsJPY - liabilitiesJPY };
}

export interface Group<K extends string> {
  key: K;
  valueJPY: number;
  share: number;
  items: Holding[];
}

/** 切り口ごとに集計する。order を渡せばその順、なければ金額の大きい順。 */
export function groupHoldings<K extends string>(
  d: Dataset,
  keyOf: (h: Holding) => K,
  order?: readonly K[],
): Group<K>[] {
  const total = totals(d).assetsJPY;
  const map = new Map<K, Group<K>>();
  for (const h of d.holdings) {
    const k = keyOf(h);
    const g = map.get(k) ?? { key: k, valueJPY: 0, share: 0, items: [] };
    g.valueJPY += holdingJPY(h, d);
    g.items.push(h);
    map.set(k, g);
  }
  const groups = [...map.values()].map((g) => ({ ...g, share: g.valueJPY / total }));
  if (order) {
    return order.filter((k) => map.has(k)).map((k) => groups.find((g) => g.key === k)!);
  }
  return groups.sort((a, b) => b.valueJPY - a.valueJPY);
}

export const byClass = (d: Dataset) => groupHoldings<AssetClass>(d, (h) => h.assetClass, CLASS_ORDER);
export const byCountry = (d: Dataset) => groupHoldings<CountryCode>(d, (h) => h.country);
export const byCurrency = (d: Dataset) => groupHoldings<Currency>(d, (h) => h.currency, CURRENCIES);
export const byInstitution = (d: Dataset) => groupHoldings<string>(d, (h) => h.institution);
export const byHolder = (d: Dataset) =>
  groupHoldings<HolderId>(d, (h) => h.holder, ['office_jp', 'office_sg', 'gen1', 'gen2', 'gen3', 'gen4']);

/** 国 × 種類 の一覧表 */
export interface Matrix {
  countries: CountryCode[];
  classes: AssetClass[];
  cells: Map<string, { valueJPY: number; items: Holding[] }>;
  rowTotal: Map<CountryCode, number>;
  colTotal: Map<AssetClass, number>;
  total: number;
}

export const cellKey = (c: CountryCode, a: AssetClass) => `${c}:${a}`;

export function matrix(d: Dataset): Matrix {
  const countries = byCountry(d).map((g) => g.key);
  const classes = byClass(d).map((g) => g.key);
  const cells = new Map<string, { valueJPY: number; items: Holding[] }>();
  const rowTotal = new Map<CountryCode, number>();
  const colTotal = new Map<AssetClass, number>();
  let total = 0;
  for (const h of d.holdings) {
    const v = holdingJPY(h, d);
    const k = cellKey(h.country, h.assetClass);
    const cell = cells.get(k) ?? { valueJPY: 0, items: [] };
    cell.valueJPY += v;
    cell.items.push(h);
    cells.set(k, cell);
    rowTotal.set(h.country, (rowTotal.get(h.country) ?? 0) + v);
    colTotal.set(h.assetClass, (colTotal.get(h.assetClass) ?? 0) + v);
    total += v;
  }
  return { countries, classes, cells, rowTotal, colTotal, total };
}

/** 現金にするまでの速さごとの合計 */
export function ladder(d: Dataset): { tier: LiquidityTier; valueJPY: number; share: number }[] {
  const total = totals(d).assetsJPY;
  return TIER_ORDER.map((tier) => {
    const valueJPY = d.holdings.filter((h) => h.liquidity === tier).reduce((s, h) => s + holdingJPY(h, d), 0);
    return { tier, valueJPY, share: valueJPY / total };
  });
}

// ── Q1：今日動かせるお金 ───────────────────────────

export interface Spendable {
  /** 通貨ごとの、今日動かせる額（現地通貨） */
  byCurrency: Record<Currency, number>;
  totalJPY: number;
  /** 動かせる額を生んでいる口座 */
  accounts: Holding[];
  /** 家族全体の現金・預金 */
  familyCashJPY: number;
  /** 除いたもの（円換算） */
  excluded: { personal: number; trust: number; timeDeposit: number; pledged: number };
  /** 1週間以内に用意できるお金（円換算。売却コストと税を見込む） */
  withinWeekJPY: number;
  withinWeek: { timeDeposit: number; equity: number; bond: number };
}

export function spendable(d: Dataset): Spendable {
  const byCur = Object.fromEntries(CURRENCIES.map((c) => [c, 0])) as Record<Currency, number>;
  const accounts: Holding[] = [];
  const excluded = { personal: 0, trust: 0, timeDeposit: 0, pledged: 0 };
  let familyCashJPY = 0;

  for (const h of d.holdings) {
    if (h.assetClass !== 'cash') continue;
    const holder = holderOf(d, h.holder);
    const jpy = holdingJPY(h, d);
    familyCashJPY += jpy;
    if (holder.kind === 'person') {
      excluded.personal += jpy;
      continue;
    }
    if (holder.kind === 'trust' || !holder.usableByOffice) {
      excluded.trust += jpy;
      continue;
    }
    if (h.liquidity !== 'today') {
      excluded.timeDeposit += jpy;
      continue;
    }
    const pledged = h.pledged ?? 0;
    excluded.pledged += toJPY(pledged, h.currency, d.fx);
    byCur[h.currency] += h.value - pledged;
    accounts.push(h);
  }

  const totalJPY = CURRENCIES.reduce((s, c) => s + toJPY(byCur[c], c, d.fx), 0);

  const withinWeek = { timeDeposit: excluded.timeDeposit, equity: 0, bond: 0 };
  for (const h of d.holdings) {
    if (h.liquidity !== 'week' || !holderOf(d, h.holder).usableByOffice) continue;
    if (h.assetClass === 'listed_equity') withinWeek.equity += holdingJPY(h, d) * (1 - d.policy.saleHaircut.listed_equity);
    if (h.assetClass === 'bond') withinWeek.bond += holdingJPY(h, d) * (1 - d.policy.saleHaircut.bond);
  }
  const withinWeekJPY = totalJPY + withinWeek.timeDeposit + withinWeek.equity + withinWeek.bond;

  return { byCurrency: byCur, totalJPY, accounts, familyCashJPY, excluded, withinWeekJPY, withinWeek };
}

// ── 方針に関わる比率 ─────────────────────────────

export const PRIVATE_CLASSES: readonly AssetClass[] = ['fund', 'private_company', 'other'];

export interface PrivateExposure {
  investedJPY: number;
  uncalledJPY: number;
  totalJPY: number;
  share: number;
}

export function privateExposure(d: Dataset): PrivateExposure {
  let investedJPY = 0;
  let uncalledJPY = 0;
  for (const h of d.holdings) {
    if (!PRIVATE_CLASSES.includes(h.assetClass)) continue;
    investedJPY += holdingJPY(h, d);
    uncalledJPY += toJPY(h.uncalled ?? 0, h.currency, d.fx);
  }
  const totalJPY = investedJPY + uncalledJPY;
  return { investedJPY, uncalledJPY, totalJPY, share: totalJPY / totals(d).assetsJPY };
}

/** 評価日が古い資産（既定は180日より前） */
export function staleHoldings(d: Dataset, days = 180): Holding[] {
  return d.holdings
    .filter((h) => daysBetween(h.valuationDate, d.asOf) > days)
    .sort((a, b) => (a.valuationDate < b.valuationDate ? -1 : 1));
}

export function byMethod(d: Dataset): { method: ValuationMethod; valueJPY: number; share: number }[] {
  const total = totals(d).assetsJPY;
  const order: ValuationMethod[] = ['market', 'balance', 'appraisal', 'nav', 'last_round', 'book'];
  return order
    .map((method) => {
      const valueJPY = d.holdings.filter((h) => h.method === method).reduce((s, h) => s + holdingJPY(h, d), 0);
      return { method, valueJPY, share: valueJPY / total };
    })
    .filter((x) => x.valueJPY > 0);
}

/** 家業の株式は3つの持ち分を1つの資産として数える（集中の度合いを見るため） */
export function topExposures(d: Dataset, n = 5): { name: string; valueJPY: number; share: number }[] {
  const total = totals(d).assetsJPY;
  const map = new Map<string, number>();
  for (const h of d.holdings) {
    const name = h.assetClass === 'family_business' ? '家業の事業会社株式（3つの持ち分の合計）' : h.name;
    map.set(name, (map.get(name) ?? 0) + holdingJPY(h, d));
  }
  return [...map.entries()]
    .map(([name, valueJPY]) => ({ name, valueJPY, share: valueJPY / total }))
    .sort((a, b) => b.valueJPY - a.valueJPY)
    .slice(0, n);
}

/** 外貨建ての純資産（円換算）。外貨がそろって動いたときの影響を見るため */
export function foreignNetJPY(d: Dataset): number {
  const assets = d.holdings.filter((h) => h.currency !== 'JPY').reduce((s, h) => s + holdingJPY(h, d), 0);
  const debts = d.liabilities
    .filter((l) => l.currency !== 'JPY')
    .reduce((s, l) => s + toJPY(l.balance, l.currency, d.fx), 0);
  return assets - debts;
}
