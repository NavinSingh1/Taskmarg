import { DEMO_LOGIN, type PersonKey, type Role, SAMPLE_PEOPLE, SAMPLE_PROJECTS, SAMPLE_TASKS, type TaskStatus } from '@trestle/shared';
import { type Space, buildSpace } from '@/hooks/space';
import type { TaskActions } from '@/hooks/task-actions';
import { addDays, isWeekend, today, weekday } from './dates';
import type { Person, Project, Task } from './types';

const nothing: TaskActions = { open: () => {}, toggle: () => {}, update: async () => true, move: async () => {}, reschedule: () => {}, remove: async () => {} };
const COMMENTS: Record<string, number> = { 'WEB-6': 2, 'WEB-5': 1, 'MOB-4': 1, 'PAY-4': 1 };
const workday = (day: string) => (!isWeekend(day) ? day : addDays(day, weekday(day) === 6 ? -1 : 1));

/** The sample company's people, projects and tasks. Nothing here comes from a real workspace. */
export function sampleParts() {
  const now = today();
  const people: Person[] = Object.entries(SAMPLE_PEOPLE).map(([id, p]) => ({ id, email: '', ...p }));
  const count = new Map<string, number>();
  const tasks: Task[] = SAMPLE_TASKS.map(([key, status, title, who, priority, start, due, label, done, total, after]) => {
    const n = (count.get(key) ?? 0) + 1;
    count.set(key, n);
    const end = workday(addDays(now, due));
    const begin = workday(addDays(now, start));
    return { id: `${key}-${n}`, code: `${key}-${n}`, projectId: key, title, status: status as TaskStatus, priority, label, start: begin < end ? begin : end, due: end, completedOn: null, assigneeId: who, dependsOnId: after === undefined ? null : `${key}-${after + 1}`, position: n, version: 1, stepsDone: done, stepsTotal: total, comments: COMMENTS[`${key}-${n}`] ?? 0, files: 0 };
  });
  const projects: Project[] = SAMPLE_PROJECTS.map((p) => ({ id: p.key, key: p.key, name: p.name, color: p.color, about: p.about, isPrivate: !!p.isPrivate, leadId: p.lead, team: [...new Set<PersonKey>([p.lead, ...SAMPLE_TASKS.filter((t) => t[0] === p.key).map((t) => t[3])])] }));
  return { people, projects, tasks };
}

/** The sample company for the pictures of the product on the website, seen by the demo person with this role. */
export function sampleSpace(role: Role = 'ADMIN', parts = sampleParts()): Space {
  const { people, projects, tasks } = parts;
  const me = people.find((p) => p.id === DEMO_LOGIN[role])!;
  return buildSpace({ id: 'sample', name: 'Northwind Studio', plan: 'BUSINESS', isDemo: false, role, me, organization: { industry: 'Agency and consulting', teamSize: '1–10', country: '', website: '', phone: '', address: '' }, people }, projects, tasks, nothing);
}
