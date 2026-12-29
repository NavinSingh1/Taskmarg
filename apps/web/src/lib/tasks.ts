import { type Day, addDays, fromToday, plural, today } from './dates';
import type { Task } from './types';

export const isDone = (t: Pick<Task, 'status'>) => t.status === 'DONE';
export const isLate = (t: Pick<Task, 'status' | 'due'>) => !isDone(t) && fromToday(t.due) < 0;
export const daysLate = (t: Pick<Task, 'due'>) => -fromToday(t.due);
export const byDue = (a: Task, b: Task) => a.due.localeCompare(b.due) || a.position - b.position;

export interface Pace { total: number; done: number; expected: number; donePercent: number; expectedPercent: number; start: Day; end: Day; text: string; late: boolean }

/** Compares the share of tasks finished with the share the plan expected by today. */
export function pace(tasks: Task[]): Pace {
  const total = tasks.length;
  const done = tasks.filter(isDone).length;
  const expected = tasks.filter((t) => fromToday(t.due) < 0).length;
  const worst = Math.max(0, ...tasks.filter(isLate).map(daysLate));
  const sorted = (pick: 'start' | 'due') => tasks.map((t) => t[pick]).sort();
  return {
    total, done, expected,
    donePercent: total ? (done / total) * 100 : 0,
    expectedPercent: total ? (expected / total) * 100 : 0,
    start: sorted('start')[0] ?? today(),
    end: sorted('due').at(-1) ?? addDays(today(), 14),
    text: !total ? 'No tasks yet' : done === total ? 'Finished' : worst ? `${plural(worst, 'day')} late` : 'On time',
    late: worst > 0,
  };
}

export interface Filter { q?: string; assigneeId?: string; priority?: number; label?: string }
export const hasFilter = (f: Filter) => !!(f.q || f.assigneeId || f.priority || f.label);
export const applyFilter = (tasks: Task[], f: Filter) =>
  tasks.filter((t) => (!f.q || `${t.title} ${t.code}`.toLowerCase().includes(f.q.toLowerCase())) && (!f.assigneeId || t.assigneeId === f.assigneeId) && (!f.priority || t.priority === f.priority) && (!f.label || t.label === f.label));

export const fileSize = (bytes: number) => (bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`);
export const money = (cents: number, currency = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
