import { CURRENCY_SYMBOL } from './labels';
import type { Currency, FxRates } from './types';

export const MINUS = '−';

export function toJPY(amount: number, currency: Currency, fx: FxRates): number {
  return amount * fx[currency];
}

export function convert(amount: number, from: Currency, to: Currency, fx: FxRates): number {
  if (from === to) return amount;
  return (amount * fx[from]) / fx[to];
}

function grouped(n: number): string {
  return Math.round(n).toLocaleString('ja-JP');
}

/**
 * 金額を兆・億・万で表す（符号なし）。
 * - 1兆以上：「1兆2,017億」
 * - 100億以上：億に丸める「460億」
 * - 1億以上：億と万（100万の位まで）「27億4,300万」
 * - 1万以上：万に丸める「240万」
 */
export function jpUnits(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e12) {
    const cho = Math.floor(abs / 1e12);
    const oku = Math.round((abs - cho * 1e12) / 1e8);
    if (oku >= 10000) return `${cho + 1}兆`;
    return oku > 0 ? `${cho}兆${grouped(oku)}億` : `${cho}兆`;
  }
  if (abs >= 1e10) {
    const oku = Math.round(abs / 1e8);
    if (oku >= 10000) return '1兆';
    return `${grouped(oku)}億`;
  }
  if (abs >= 1e8) {
    let oku = Math.floor(abs / 1e8);
    let man = Math.round((abs - oku * 1e8) / 1e6) * 100;
    if (man >= 10000) {
      oku += 1;
      man = 0;
    }
    return man > 0 ? `${oku}億${grouped(man)}万` : `${oku}億`;
  }
  if (abs >= 1e4) {
    const man = Math.round(abs / 1e4);
    if (man >= 10000) return '1億';
    return `${grouped(man)}万`;
  }
  return grouped(abs);
}

export interface MoneyFormatOptions {
  /** 正の値に「+」をつける */
  signed?: boolean;
}

/** 「460億円」「$1億3,400万」「−£240万」のように書く */
export function formatMoney(amount: number, currency: Currency, opts: MoneyFormatOptions = {}): string {
  const rounded = Math.abs(amount) < 0.5 ? 0 : amount;
  const sign = rounded < 0 ? MINUS : opts.signed && rounded > 0 ? '+' : '';
  const body = jpUnits(rounded);
  if (currency === 'JPY') return `${sign}${body}円`;
  return `${sign}${CURRENCY_SYMBOL[currency]}${body}`;
}

/** 割合（0.398 → 「39.8%」） */
export function formatPct(ratio: number, digits = 1): string {
  const n = Number((ratio * 100).toFixed(digits));
  if (n === 0) return `${(0).toFixed(digits)}%`;
  return `${n < 0 ? MINUS : ''}${Math.abs(n).toFixed(digits)}%`;
}

/** 上から digits 桁で切り上げる（手当ての額を、実行しやすい区切りにする） */
export function roundUpNice(x: number, digits = 2): number {
  if (x <= 0) return 0;
  const p = Math.pow(10, Math.floor(Math.log10(x)) - (digits - 1));
  return Math.ceil(x / p - 1e-9) * p;
}

/** 上から digits 桁で切り捨てる（方針の範囲に収まる上限など） */
export function roundDownNice(x: number, digits = 2): number {
  if (x <= 0) return 0;
  const p = Math.pow(10, Math.floor(Math.log10(x)) - (digits - 1));
  return Math.floor(x / p + 1e-9) * p;
}

/** 株価（「$64.00」） */
export function formatPrice(price: number, currency: Currency): string {
  const body = price.toLocaleString('ja-JP', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === 'JPY' ? `${body}円` : `${CURRENCY_SYMBOL[currency]}${body}`;
}

/** 株数（6400万株 → 「6,400万株」） */
export function formatShares(n: number): string {
  return `${jpUnits(n)}株`;
}
