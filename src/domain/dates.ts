// 日付は 'YYYY-MM-DD' の文字列で扱い、計算は UTC で行う（時差の影響を受けない）。

const WEEKDAY = '日月火水木金土';

export function parseDate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(s: string, n: number): string {
  const d = parseDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return toISODate(d);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000);
}

export function isWeekend(s: string): boolean {
  const day = parseDate(s).getUTCDay();
  return day === 0 || day === 6;
}

/** n 営業日前（土日を飛ばす。祝日は考えない） */
export function subtractBusinessDays(s: string, n: number): string {
  let d = s;
  let left = n;
  while (left > 0) {
    d = addDays(d, -1);
    if (!isWeekend(d)) left -= 1;
  }
  return d;
}

/** 来月の末日 */
export function endOfNextMonth(s: string): string {
  const d = parseDate(s);
  return toISODate(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 2, 0)));
}

/** 「12月18日（金）」 */
export function formatDate(s: string, opts: { weekday?: boolean; year?: boolean } = {}): string {
  const d = parseDate(s);
  const y = opts.year ? `${d.getUTCFullYear()}年` : '';
  const w = opts.weekday === false ? '' : `（${WEEKDAY[d.getUTCDay()]}）`;
  return `${y}${d.getUTCMonth() + 1}月${d.getUTCDate()}日${w}`;
}

/** 「12/18」 */
export function formatDateShort(s: string): string {
  const d = parseDate(s);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

/** 'YYYY-MM-DDTHH:mm' → 「12月8日 7:00」 */
export function formatDateTime(s: string): string {
  const [date, time = ''] = s.split('T');
  const [h, m] = time.split(':');
  return `${formatDate(date, { weekday: false })} ${Number(h)}:${m ?? '00'}`;
}

/** 'YYYY-MM-DDTHH:mm' → 「7:30」 */
export function formatTime(s: string): string {
  const [h, m] = (s.split('T')[1] ?? '0:00').split(':');
  return `${Number(h)}:${m ?? '00'}`;
}

/** 'YYYY-MM-DDTHH:mm' → 「12月9日（水）4:00」 */
export function formatDateTimeW(s: string): string {
  return `${formatDate(s.slice(0, 10))}${formatTime(s)}`;
}

function parseDateTime(s: string): number {
  const [date, time = '00:00'] = s.split('T');
  const [h, m] = time.split(':').map(Number);
  return parseDate(date).getTime() + (h * 60 + (m || 0)) * 60_000;
}

/** 同じ時間帯で書いた2つの時刻の差（分） */
export function minutesBetween(from: string, to: string): number {
  return Math.round((parseDateTime(to) - parseDateTime(from)) / 60_000);
}

/** 1230分 → 「20時間30分」 */
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}分`;
  return r === 0 ? `${h}時間` : `${h}時間${r}分`;
}
