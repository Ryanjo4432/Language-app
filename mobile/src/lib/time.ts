import { translate } from './i18n';

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day, e.g. 2026-11-08 */
export function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** ISO-8601 week, e.g. 2026-W45 */
export function isoWeekKey(d = new Date()): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${pad(week)}`;
}

/** The ISO week before the current one. */
export function lastWeekKey(d = new Date()): string {
  return isoWeekKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7));
}

export function weekRange(key: string): { start: Date; end: Date } {
  const [y, w] = key.split('-W').map(Number) as [number, number];
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const day = jan4.getUTCDay() || 7;
  const start = new Date(jan4);
  start.setUTCDate(jan4.getUTCDate() - day + 1 + (w - 1) * 7);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return { start, end };
}

export function weekTitle(key: string): string {
  const [y, w] = key.split('-W');
  return translate('weeks.weekN', { n: Number(w), year: y! });
}

export function weekDates(key: string): string {
  const { start, end } = weekRange(key);
  const f = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `${f(start)} – ${f(end)}`;
}
