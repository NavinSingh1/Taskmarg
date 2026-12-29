import { Injectable } from '@nestjs/common';
import { ASSIGNEE_FIELDS, STATUS_LABEL } from '@trestle/shared';
import { AccessService } from '../access/access.service.js';
import type { Ctx } from '../access/context.js';
import { addDays, toDate, toDay } from '../common/dates.js';
import { conflict, forbidden, invalid, notFound } from '../common/errors.js';
import { PrismaService } from '../common/prisma.service.js';
import type { Prisma, Task } from '../generated/prisma/client.js';
import { HistoryService } from '../insights/history.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { TASK_INCLUDE, taskView } from './task.view.js';
import type { CreateTaskDto, ListTasksDto, MoveTaskDto, UpdateTaskDto } from './tasks.dto.js';

const GAP = 1024;
const parseDay = (day: string, field: string) => { try { return toDate(day); } catch { throw invalid('Choose a real date.', field); } };

@Injectable()
export class TasksService {
  constructor(private readonly db: PrismaService, private readonly access: AccessService, private readonly history: HistoryService, private readonly notifications: NotificationsService, private readonly live: RealtimeService) {}

  async list(ctx: Ctx, q: ListTasksDto) {
    const code = q.q?.match(/^([a-z0-9]{3})-(\d{1,9})$/i);
    const where: Prisma.TaskWhereInput = {
      AND: [
        this.access.visibleTasks(ctx),
        {
          projectId: q.projectId, status: q.status, priority: q.priority, label: q.label,
          assigneeId: q.assigneeId === 'none-assigned' ? null : q.assigneeId,
          ...(code ? { number: Number(code[2]), project: { key: code[1]!.toUpperCase() } } : q.q ? { title: { contains: q.q, mode: 'insensitive' } } : {}),
        },
      ],
    };
    const dir = q.dir ?? 'asc';
    const order: Record<NonNullable<ListTasksDto['sort']>, Prisma.TaskOrderByWithRelationInput> = { number: { number: dir }, title: { title: dir }, status: { status: dir }, assignee: { assignee: { name: dir } }, priority: { priority: dir }, due: { dueDate: dir } };
    const size = q.pageSize ?? 25;
    const page = q.page ?? 1;
    const [items, total] = await Promise.all([
      this.db.task.findMany({ where, include: TASK_INCLUDE, orderBy: q.sort ? [order[q.sort], { id: 'asc' }] : [{ position: 'asc' }, { id: 'asc' }], skip: (page - 1) * size, take: size }),
      this.db.task.count({ where }),
    ]);
    return { items: items.map(taskView), total, page, pages: Math.max(1, Math.ceil(total / size)) };
  }

  async detail(ctx: Ctx, id: string) {
    const { task, manages, works } = await this.access.task(ctx, id);
    const [row, extra] = await Promise.all([
      this.db.task.findUniqueOrThrow({ where: { id }, include: TASK_INCLUDE }),
      this.db.task.findUniqueOrThrow({
        where: { id },
        select: {
          description: true,
          steps: { orderBy: { position: 'asc' }, select: { id: true, text: true, done: true } },
          comments: { orderBy: { createdAt: 'asc' }, select: { id: true, body: true, createdAt: true, author: { select: { id: true, name: true } }, files: { orderBy: { createdAt: 'asc' }, select: { id: true, fileName: true, mimeType: true, size: true } } } },
          attachments: { orderBy: { createdAt: 'desc' }, select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true, uploaderId: true } },
          activities: { orderBy: { createdAt: 'desc' }, take: 30, select: { id: true, text: true, createdAt: true, actor: { select: { id: true, name: true } } } },
          dependents: { where: { deletedAt: null }, select: { id: true, title: true } },
          dependsOn: { select: { id: true, title: true, deletedAt: true } },
        },
      }),
    ]);
    const { comments, attachments, steps, activities, dependents, dependsOn, description } = extra;
    return { ...taskView(row), description, steps, commentList: comments, attachments, history: activities, dependents, dependsOn: dependsOn && !dependsOn.deletedAt ? { id: dependsOn.id, title: dependsOn.title } : null, leadId: task.project.leadId, may: { manage: manages, work: works } };
  }

  async create(ctx: Ctx, dto: CreateTaskDto) {
    const project = await this.access.managedProject(ctx, dto.projectId);
    const due = dto.due ?? dto.start ?? addDays(ctx.today, 5);
    const start = dto.start ?? (due < ctx.today ? due : ctx.today);
    const status = dto.status ?? 'TODO';
    const startDate = parseDay(start, 'start');
    const dueDate = parseDay(due, 'due');
    if (start > due) throw invalid('The start date is after the due date.', 'start');
    if (dto.assigneeId) await this.access.requireMember(ctx.workspaceId, dto.assigneeId);
    if (dto.dependsOnId) await this.checkDependency(project.id, null, dto.dependsOnId);
    const task = await this.db.$transaction(async (tx) => {
      const { taskCounter } = await tx.project.update({ where: { id: project.id }, data: { taskCounter: { increment: 1 } } });
      const last = await tx.task.aggregate({ where: { projectId: project.id, status }, _max: { position: true } });
      return tx.task.create({
        data: {
          workspaceId: ctx.workspaceId, projectId: project.id, number: taskCounter, title: dto.title, description: dto.description ?? '', status, priority: dto.priority ?? 0, label: dto.label ?? 'Planning', startDate, dueDate,
          assigneeId: dto.assigneeId ?? null, dependsOnId: dto.dependsOnId ?? null, position: (last._max.position ?? 0) + GAP, completedOn: status === 'DONE' ? toDate(ctx.today) : null,
        },
        include: TASK_INCLUDE,
      });
    });
    await this.history.activity(ctx, { project, task, text: 'created', share: true });
    await this.notifyAssigned(ctx, task);
    await this.live.projectChanged(ctx.workspaceId, project.id);
    return taskView(task);
  }

  async update(ctx: Ctx, id: string, dto: UpdateTaskDto) {
    const { task, manages, works } = await this.access.task(ctx, id);
    const { version, start, due, ...rest } = dto;
    const changed = Object.entries({ ...rest, start, due }).filter(([, v]) => v !== undefined).map(([k]) => k);
    if (!works) throw forbidden('You can only update tasks assigned to you.');
    if (!manages && changed.some((k) => !(ASSIGNEE_FIELDS as readonly string[]).includes(k))) throw forbidden('Only the project lead, managers, admins and founders can change that.');
    if (rest.assigneeId) await this.access.requireMember(ctx.workspaceId, rest.assigneeId);
    if (rest.dependsOnId) await this.checkDependency(task.projectId, id, rest.dependsOnId);

    // Moving one date past the other takes the other along, as on the timeline.
    let startDate = start ? parseDay(start, 'start') : task.startDate;
    let dueDate = due ? parseDay(due, 'due') : task.dueDate;
    if (startDate > dueDate) {
      if (start && due) throw invalid('The start date is after the due date.', 'start');
      if (start) dueDate = startDate; else startDate = dueDate;
    }
    const { count } = await this.db.task.updateMany({
      where: { id, deletedAt: null, ...(version ? { version } : {}) },
      data: { ...rest, startDate, dueDate, version: { increment: 1 }, ...this.completion(ctx, task, rest.status) },
    });
    if (!count) throw conflict('version', 'Someone else changed this task. The latest version is shown now.');
    const updated = await this.db.task.findUniqueOrThrow({ where: { id }, include: TASK_INCLUDE });

    if (rest.status && rest.status !== task.status) await this.statusChanged(ctx, task, rest.status);
    if (rest.assigneeId !== undefined && rest.assigneeId !== task.assigneeId) {
      const name = rest.assigneeId ? (await this.db.user.findUniqueOrThrow({ where: { id: rest.assigneeId } })).name : null;
      await this.history.activity(ctx, { project: task.project, task, text: name ? `assigned ${name} to` : 'removed the assignee from' });
      await this.notifyAssigned(ctx, updated);
    }
    if ((start || due) && (toDay(task.startDate) !== toDay(startDate) || toDay(task.dueDate) !== toDay(dueDate))) await this.history.activity(ctx, { project: task.project, task, text: 'moved the dates of' });
    await this.live.projectChanged(ctx.workspaceId, task.projectId, task.assigneeId ? [task.assigneeId] : []);
    return taskView(updated);
  }

  /** Drops a card into a column, before another card or at the end. */
  async move(ctx: Ctx, id: string, { status, beforeId }: MoveTaskDto) {
    const { task, works } = await this.access.task(ctx, id);
    if (!works) throw forbidden('You can only move tasks assigned to you.');
    const position = await this.positionFor(task, status, beforeId ?? null);
    const updated = await this.db.task.update({ where: { id }, data: { status, position, version: { increment: 1 }, ...this.completion(ctx, task, status) }, include: TASK_INCLUDE });
    if (status !== task.status) await this.statusChanged(ctx, task, status);
    await this.live.projectChanged(ctx.workspaceId, task.projectId);
    return taskView(updated);
  }

  /** Hides a task. It can be restored for 30 days, then the nightly job removes it for good. */
  async remove(ctx: Ctx, id: string) {
    const { task, manages } = await this.access.task(ctx, id);
    if (!manages) throw forbidden('Only the project lead, managers, admins and founders can delete tasks.');
    const audience = await this.access.audience(task.projectId);
    await this.db.task.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.history.audit(ctx, 'task.deleted', `${task.project.key}-${task.number} ${task.title}`);
    this.live.toUsers(ctx.workspaceId, audience, { type: 'project', projectId: task.projectId });
  }

  async restore(ctx: Ctx, id: string) {
    const task = await this.db.task.findFirst({ where: { id, workspaceId: ctx.workspaceId, deletedAt: { not: null } } });
    if (!task) throw notFound('Task');
    await this.access.managedProject(ctx, task.projectId);
    await this.db.task.update({ where: { id }, data: { deletedAt: null } });
    await this.live.projectChanged(ctx.workspaceId, task.projectId);
  }

  private completion(ctx: Ctx, task: Task, status?: string) {
    if (!status || status === task.status) return {};
    return { completedOn: status === 'DONE' ? toDate(ctx.today) : null };
  }

  private async statusChanged(ctx: Ctx, task: Task & { project: { id: string; name: string; isPrivate: boolean; leadId: string | null } }, status: keyof typeof STATUS_LABEL) {
    await this.history.activity(ctx, { project: task.project, task, text: status === 'DONE' ? 'finished' : `moved to ${STATUS_LABEL[status]}:`, share: status === 'DONE' || status === 'IN_REVIEW' });
    if (status === 'IN_REVIEW') await this.notifications.send({ workspaceId: ctx.workspaceId, to: [task.project.leadId], type: 'REVIEW', actor: ctx.user, taskId: task.id, text: `asked for a review of ${task.title}` });
  }

  private notifyAssigned(ctx: Ctx, task: { id: string; title: string; assigneeId: string | null }) {
    return this.notifications.send({ workspaceId: ctx.workspaceId, to: [task.assigneeId], type: 'ASSIGNED', actor: ctx.user, taskId: task.id, text: `assigned you to ${task.title}` });
  }

  private async positionFor(task: Task, status: Task['status'], beforeId: string | null): Promise<number> {
    const column = await this.db.task.findMany({ where: { projectId: task.projectId, status, deletedAt: null, id: { not: task.id } }, orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { id: true, position: true } });
    const at = beforeId ? column.findIndex((t) => t.id === beforeId) : -1;
    if (at < 0) return (column.at(-1)?.position ?? 0) + GAP;
    const before = column[at - 1]?.position ?? column[at]!.position - 2 * GAP;
    const middle = (before + column[at]!.position) / 2;
    if (middle > before && middle < column[at]!.position) return middle;
    // No room left between two cards: space the column out again.
    await this.db.$transaction(column.map((t, i) => this.db.task.update({ where: { id: t.id }, data: { position: (i + (i >= at ? 2 : 1)) * GAP } })));
    return (at + 1) * GAP;
  }

  private async checkDependency(projectId: string, taskId: string | null, dependsOnId: string) {
    let next: string | null = dependsOnId;
    for (let first = true, hops = 0; next && hops < 500; first = false, hops++) {
      if (next === taskId) throw invalid('Those tasks would wait for each other.', 'dependsOnId');
      const found: { dependsOnId: string | null } | null = await this.db.task.findFirst({ where: { id: next, projectId, deletedAt: null }, select: { dependsOnId: true } });
      if (!found && first) throw invalid('Choose a task from the same project.', 'dependsOnId');
      next = found?.dependsOnId ?? null;
    }
  }
}
