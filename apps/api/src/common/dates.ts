/** Task dates are calendar days without a time. They travel as "YYYY-MM-DD" and are stored as DATE. */
const DAY = 86_400_000;

export const toDate = (day: string): Date => {
  const date = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) throw new RangeError(`Not a date: ${day}`);
  return date;
};
export const toDay = (date: Date): string => date.toISOString().slice(0, 10);
export const addDays = (day: string, n: number): string => toDay(new Date(toDate(day).getTime() + n * DAY));
export const daysBetween = (from: string, to: string): number => Math.round((toDate(to).getTime() - toDate(from).getTime()) / DAY);
export const isWeekend = (day: string): boolean => [0, 6].includes(toDate(day).getUTCDay());

/** The person's own calendar day, sent by the app. Accepted only when it is plausible for some time zone. */
export function clientToday(header: unknown): string {
  const server = toDay(new Date());
  if (typeof header !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(header)) return server;
  try {
    return Math.abs(daysBetween(server, header)) <= 1 ? header : server;
  } catch {
    return server;
  }
}
