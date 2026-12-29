import { toDay } from '../common/dates.js';
import type { Prisma } from '../generated/prisma/client.js';

/** What a list of tasks needs from the database, and the shape the app receives. */
export const TASK_INCLUDE = { project: { select: { key: true } }, steps: { select: { done: true } }, _count: { select: { comments: true, attachments: true } } } satisfies Prisma.TaskInclude;
type Row = Prisma.TaskGetPayload<{ include: typeof TASK_INCLUDE }>;

export const taskView = (t: Row) => ({
  id: t.id,
  code: `${t.project.key}-${t.number}`,
  projectId: t.projectId,
  title: t.title,
  status: t.status,
  priority: t.priority,
  label: t.label,
  start: toDay(t.startDate),
  due: toDay(t.dueDate),
  completedOn: t.completedOn ? toDay(t.completedOn) : null,
  assigneeId: t.assigneeId,
  dependsOnId: t.dependsOnId,
  position: t.position,
  version: t.version,
  stepsDone: t.steps.filter((s) => s.done).length,
  stepsTotal: t.steps.length,
  comments: t._count.comments,
  files: t._count.attachments,
});
export type TaskView = ReturnType<typeof taskView>;
