/** Days are plain text such as 2026-12-31, so a due date is the same day for everyone. */
export type Day = string;

const at = (day: Day) => new Date(`${day}T12:00:00Z`);
const text = (day: Day, options: Intl.DateTimeFormatOptions) => at(day).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const today = (): Day => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const addDays = (day: Day, n: number): Day => iso(new Date(at(day).getTime() + n * 864e5));
/** Whole days from today. Negative means in the past. */
export const fromToday = (day: Day): number => daysBetween(today(), day);
export const daysBetween = (a: Day, b: Day): number => Math.round((at(b).getTime() - at(a).getTime()) / 864e5);
/** 0 is Sunday. */
export const weekday = (day: Day): number => at(day).getUTCDay();
export const isWeekend = (day: Day): boolean => [0, 6].includes(weekday(day));
export const nextWorkday = (day: Day): Day => { let d = day; while (isWeekend(d)) d = addDays(d, 1); return d; };
export const dayOfMonth = (day: Day): number => at(day).getUTCDate();

export const short = (day: Day) => text(day, { day: 'numeric', month: 'short' });
export const long = (day: Day) => text(day, { day: 'numeric', month: 'long', year: 'numeric' });
export const weekdayShort = (day: Day) => text(day, { weekday: 'short', day: 'numeric' });
export const monthName = (day: Day) => text(day, { month: 'long' });
export const monthYear = (day: Day) => text(day, { month: 'long', year: 'numeric' });
export const nearby = (day: Day) => { const n = fromToday(day); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : short(day); };

export const plural = (n: number, word: string) => `${n} ${n === 1 ? word : word === 'person' ? 'people' : `${word}s`}`;

export function ago(time: string): string {
  const minutes = Math.floor((Date.now() - new Date(time).getTime()) / 6e4);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${plural(minutes, 'minute')} ago`;
  if (minutes < 1440) return `${plural(Math.floor(minutes / 60), 'hour')} ago`;
  return new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
export const clock = (time: string) => new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
/** The calendar day of a moment, where the reader is. */
export const dayOf = (time: string): Day => new Date(time).toLocaleDateString('sv-SE');
/** Working time between two moments, such as "7h 05m". */
export function worked(from: string, to: string | number): string {
  const minutes = Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 6e4));
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}
export function dayHeading(time: string): string {
  const d = new Date(time);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const n = fromToday(day);
  return n === 0 ? 'Today' : n === -1 ? 'Yesterday' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
}
