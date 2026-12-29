import { Injectable } from '@nestjs/common';
import { PRIORITY_LABEL, STATUS_LABEL, planHas, seesAllProjects } from '@trestle/shared';
import { AccessService } from '../access/access.service.js';
import type { Ctx } from '../access/context.js';
import { addDays, isWeekend, toDay } from '../common/dates.js';
import { conflict } from '../common/errors.js';
import { PrismaService } from '../common/prisma.service.js';
import { TASK_INCLUDE, taskView } from '../tasks/task.view.js';

/** Numbers and lists behind Home, Reports and Workload, always limited to projects the person can see. */
@Injectable()
export class InsightsService {
  constructor(private readonly db: PrismaService, private readonly access: AccessService) {}

  /** Every visible task in the short form that Home, Projects and the calendar draw. */
  async overview(ctx: Ctx) {
    const tasks = await this.db.task.findMany({ where: this.access.visibleTasks(ctx), include: TASK_INCLUDE, orderBy: [{ position: 'asc' }, { id: 'asc' }], take: 5000 });
    return tasks.map(taskView);
  }

  async activity(ctx: Ctx) {
    const rows = await this.db.activity.findMany({
      where: { workspaceId: ctx.workspaceId, OR: [{ projectId: null }, { projectId: { in: await this.visibleIds(ctx) } }] }, orderBy: { createdAt: 'desc' }, take: 20,
      select: { id: true, text: true, createdAt: true, projectId: true, actor: { select: { id: true, name: true } }, task: { select: { id: true, title: true, deletedAt: true } } },
    });
    return rows.map(({ task, ...a }) => ({ ...a, task: task && !task.deletedAt ? { id: task.id, title: task.title } : null }));
  }

  async reports(ctx: Ctx) {
    this.requirePlan(ctx);
    const tasks = await this.slim(ctx);
    const weeks = Array.from({ length: 11 }, (_, i) => addDays(ctx.today, (i - 6) * 7)).map((day) => ({
      day,
      // Work due today still has the rest of the day, so it is not expected yet.
      planned: tasks.filter((t) => t.due < day || (t.due === day && day !== ctx.today)).length,
      finished: day <= ctx.today ? tasks.filter((t) => t.completedOn && t.completedOn <= day).length : null,
    }));
    const people = new Map<string, { open: number; late: number }>();
    for (const t of tasks.filter((x) => x.status !== 'DONE' && x.assigneeId)) {
      const p = people.get(t.assigneeId!) ?? { open: 0, late: 0 };
      p.open++;
      if (t.due < ctx.today) p.late++;
      people.set(t.assigneeId!, p);
    }
    return { total: tasks.length, finished: tasks.filter((t) => t.status === 'DONE').length, expected: weeks[6]!.planned, weeks, people: [...people].map(([userId, v]) => ({ userId, ...v })).sort((a, b) => b.open - a.open) };
  }

  /** Open tasks per person for the next ten working days. Late tasks count today. */
  async workload(ctx: Ctx) {
    this.requirePlan(ctx);
    const days: string[] = [];
    for (let d = ctx.today; days.length < 10; d = addDays(d, 1)) if (!isWeekend(d)) days.push(d);
    const tasks = (await this.slim(ctx)).filter((t) => t.status !== 'DONE' && t.assigneeId);
    const members = await this.db.membership.findMany({ where: { workspaceId: ctx.workspaceId }, select: { userId: true } });
    const inMyProjects = new Set(tasks.map((t) => t.assigneeId));
    return {
      days,
      people: members.filter((m) => seesAllProjects(ctx.role) || inMyProjects.has(m.userId)).map(({ userId }) => ({
        userId,
        days: days.map((day, i) => tasks.filter((t) => t.assigneeId === userId && ((t.start <= day && t.due >= day) || (i === 0 && t.due < ctx.today))).map((t) => t.title)),
      })),
    };
  }

  async csv(ctx: Ctx) {
    const tasks = await this.db.task.findMany({ where: this.access.visibleTasks(ctx), orderBy: [{ projectId: 'asc' }, { number: 'asc' }], include: { project: true, assignee: true } });
    // A leading =, +, - or @ would run as a formula in a spreadsheet, so it is made plain text.
    const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;
    const rows = tasks.map((t) => [`${t.project.key}-${t.number}`, t.project.name, t.title, STATUS_LABEL[t.status], PRIORITY_LABEL[t.priority]!, t.label, t.assignee?.email ?? '', toDay(t.startDate), toDay(t.dueDate), t.description]);
    return '\ufeff' + [['code', 'project', 'title', 'status', 'priority', 'label', 'assignee', 'start', 'due', 'description'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  }

  audit(ctx: Ctx) {
    if (!planHas(ctx.plan, 'audit')) throw conflict('plan_limit', 'The audit log is part of the Business plan.');
    return this.db.auditLog.findMany({ where: { workspaceId: ctx.workspaceId }, orderBy: { createdAt: 'desc' }, take: 200, select: { id: true, actorName: true, action: true, detail: true, createdAt: true } });
  }

  private requirePlan(ctx: Ctx) {
    if (!planHas(ctx.plan, 'insights')) throw conflict('plan_limit', 'Reports and workload are part of the Pro plan.');
  }
  private async visibleIds(ctx: Ctx) {
    return (await this.db.project.findMany({ where: this.access.visibleProjects(ctx), select: { id: true } })).map((p) => p.id);
  }
  private async slim(ctx: Ctx) {
    const rows = await this.db.task.findMany({ where: this.access.visibleTasks(ctx), select: { title: true, status: true, assigneeId: true, startDate: true, dueDate: true, completedOn: true } });
    return rows.map((t) => ({ title: t.title, status: t.status, assigneeId: t.assigneeId, start: toDay(t.startDate), due: toDay(t.dueDate), completedOn: t.completedOn ? toDay(t.completedOn) : null }));
  }
}
