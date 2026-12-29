import { Injectable } from '@nestjs/common';
import { LABELS, PLAN_INFO, PRIORITY_LABEL, PROJECT_COLORS, STATUSES, STATUS_LABEL, TEMPLATES, can, mayLead } from '@trestle/shared';
import { AccessService } from '../access/access.service.js';
import type { Ctx } from '../access/context.js';
import { addDays, isWeekend, toDate } from '../common/dates.js';
import { conflict, forbidden, invalid } from '../common/errors.js';
import { PrismaService } from '../common/prisma.service.js';
import { HistoryService } from '../insights/history.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { StorageService } from '../files/storage.service.js';
import type { CreateProjectDto, ImportDto, MemberProjectsDto, UpdateProjectDto } from './projects.dto.js';

const workday = (day: string) => { let d = day; while (isWeekend(d)) d = addDays(d, 1); return d; };

@Injectable()
export class ProjectsService {
  constructor(private readonly db: PrismaService, private readonly access: AccessService, private readonly history: HistoryService, private readonly live: RealtimeService, private readonly storage: StorageService) {}

  async list(ctx: Ctx) {
    const projects = await this.db.project.findMany({
      where: this.access.visibleProjects(ctx),
      orderBy: { createdAt: 'asc' },
      include: { members: { select: { userId: true } }, tasks: { where: { deletedAt: null, assigneeId: { not: null } }, distinct: ['assigneeId'], select: { assigneeId: true } } },
    });
    return projects.map(({ members, tasks, taskCounter: _counter, workspaceId: _ws, ...p }) => ({ ...p, team: [...new Set([p.leadId, ...members.map((m) => m.userId), ...tasks.map((t) => t.assigneeId)])].filter(Boolean) as string[] }));
  }

  async create(ctx: Ctx, dto: CreateProjectDto) {
    const limit = PLAN_INFO[ctx.plan].projects;

    const template = TEMPLATES[dto.template ?? 'blank'];
    const project = await this.db.$transaction(async (tx) => {
      // One at a time per workspace, so two people cannot take the same key or slip past the limit.
      await tx.$queryRaw`SELECT "id" FROM "workspace" WHERE "id" = ${ctx.workspaceId} FOR UPDATE`;
      const count = await tx.project.count({ where: { workspaceId: ctx.workspaceId } });
      if (limit !== null && count >= limit) throw conflict('plan_limit', `The ${PLAN_INFO[ctx.plan].label} plan includes ${limit} projects. Upgrade to add more.`);
      const taken = new Set((await tx.project.findMany({ where: { workspaceId: ctx.workspaceId }, select: { key: true } })).map((p) => p.key));
      const base = (dto.name.toUpperCase().replace(/[^A-Z]/g, '') + 'PRJ').slice(0, 3);
      let key = base;
      for (let n = 1; taken.has(key); n++) key = `${base.slice(0, 2)}${n}`;
      const created = await tx.project.create({
        data: {
          workspaceId: ctx.workspaceId, key, name: dto.name, about: dto.about ?? '', isPrivate: dto.isPrivate ?? false, leadId: ctx.user.id, taskCounter: template.tasks.length,
          color: dto.color ?? PROJECT_COLORS[count % PROJECT_COLORS.length]!.color, channel: { create: { workspaceId: ctx.workspaceId, type: 'PROJECT' } },
        },
      });
      let previous: string | null = null;
      for (const [i, title] of template.tasks.entries()) {
        const start = workday(addDays(ctx.today, i * 5));
        const task: { id: string } = await tx.task.create({ data: { workspaceId: ctx.workspaceId, projectId: created.id, number: i + 1, title, priority: 2, startDate: toDate(start), dueDate: toDate(workday(addDays(start, 4))), position: (i + 1) * 1024, assigneeId: ctx.user.id, dependsOnId: previous } });
        previous = task.id;
      }
      return created;
    });
    await this.history.activity(ctx, { project, text: 'created the project', share: true });
    await this.history.audit(ctx, 'project.created', project.name);
    this.live.toWorkspace(ctx.workspaceId, { type: 'workspace' });
    return project;
  }

  async update(ctx: Ctx, id: string, dto: UpdateProjectDto) {
    const project = await this.access.managedProject(ctx, id);
    if (dto.leadId && dto.leadId !== project.leadId) {
      if (!can(ctx.role, 'projects.assignLead')) throw forbidden('Only managers, admins and founders can change the project lead.');
      const lead = await this.access.requireMember(ctx.workspaceId, dto.leadId);
      if (!mayLead(lead.role)) throw invalid('Employees and HR cannot lead a project. Change their role to Team lead first.', 'leadId');
      await this.history.audit(ctx, 'project.lead_changed', project.name);
    }
    const before = await this.access.audience(id);
    const updated = await this.db.project.update({ where: { id }, data: dto });
    this.live.toUsers(ctx.workspaceId, [...before, ...(await this.access.audience(id))], { type: 'workspace' });
    return updated;
  }

  async remove(ctx: Ctx, id: string) {
    const project = await this.access.project(ctx, id);
    const files = await this.db.attachment.findMany({ where: { projectId: id }, select: { storageKey: true } });
    await this.db.project.delete({ where: { id } });
    await Promise.allSettled(files.map((f) => this.storage.remove(f.storageKey)));
    await this.history.audit(ctx, 'project.deleted', project.name);
    this.live.toWorkspace(ctx.workspaceId, { type: 'workspace' });
  }

  async addMember(ctx: Ctx, id: string, userId: string) {
    await this.access.managedProject(ctx, id);
    await this.access.requireMember(ctx.workspaceId, userId);
    await this.db.projectMember.upsert({ where: { projectId_userId: { projectId: id, userId } }, create: { projectId: id, userId }, update: {} });
    this.live.toUsers(ctx.workspaceId, await this.access.audience(id), { type: 'workspace' });
  }

  async removeMember(ctx: Ctx, id: string, userId: string) {
    await this.access.managedProject(ctx, id);
    const open = await this.db.task.count({ where: { projectId: id, assigneeId: userId, deletedAt: null } });
    if (open) throw conflict('has_tasks', 'This person still has tasks in the project. Assign those to someone else first.');
    const before = await this.access.audience(id);
    await this.db.projectMember.deleteMany({ where: { projectId: id, userId } });
    this.live.toUsers(ctx.workspaceId, before, { type: 'workspace' });
  }

  /** Changes one person's access to several projects. Either every change is allowed and saved, or nothing is. */
  async changeMember(ctx: Ctx, userId: string, dto: MemberProjectsDto) {
    const add = [...new Set(dto.add)];
    const remove = [...new Set(dto.remove)];
    if (add.some((id) => remove.includes(id))) throw invalid('A project cannot be added and removed at the same time.', 'remove');
    await this.access.requireMember(ctx.workspaceId, userId);
    const projects = await Promise.all([...add, ...remove].map((id) => this.access.managedProject(ctx, id)));
    const leaving = projects.filter((p) => remove.includes(p.id));
    const led = leaving.find((p) => p.leadId === userId);
    if (led) throw conflict('is_lead', `This person leads ${led.name}. Choose another lead first.`);
    const busy = await this.db.task.findFirst({ where: { projectId: { in: remove }, assigneeId: userId, deletedAt: null }, select: { projectId: true } });
    if (busy) throw conflict('has_tasks', `This person still has tasks in ${leaving.find((p) => p.id === busy.projectId)!.name}. Assign those to someone else first.`);
    const audience = () => Promise.all(projects.map((p) => this.access.audience(p.id)));
    const before = await audience();
    await this.db.$transaction([
      this.db.projectMember.createMany({ data: add.map((projectId) => ({ projectId, userId })), skipDuplicates: true }),
      this.db.projectMember.deleteMany({ where: { projectId: { in: remove }, userId } }),
    ]);
    this.live.toUsers(ctx.workspaceId, [...new Set([...before, ...(await audience())].flat())], { type: 'workspace' });
  }

  /** Adds tasks from a spreadsheet. Either every row is valid and saved, or nothing is. */
  async importTasks(ctx: Ctx, id: string, { rows }: ImportDto) {
    const project = await this.access.managedProject(ctx, id);
    if (!rows.length) throw invalid('The file has no tasks.', 'rows');
    const people = new Map((await this.db.membership.findMany({ where: { workspaceId: ctx.workspaceId }, include: { user: true } })).map((m) => [m.user.email.toLowerCase(), m.userId]));
    const pick = <T>(value: string | undefined, options: readonly string[], values: readonly T[], fallback: T, row: number, what: string): T => {
      if (!value) return fallback;
      const at = options.findIndex((o) => o.toLowerCase() === value.toLowerCase());
      if (at < 0) throw invalid(`Row ${row}: ${what} "${value}" is not known. Use ${options.join(', ')}.`, 'rows');
      return values[at]!;
    };
    const data = rows.map((r, i) => {
      const row = i + 1;
      if (r.assignee && !people.has(r.assignee)) throw invalid(`Row ${row}: nobody in this workspace uses ${r.assignee}.`, 'rows');
      const due = r.due ?? r.start ?? addDays(ctx.today, 7);
      const start = r.start ?? (due < ctx.today ? due : ctx.today);
      if (start > due) throw invalid(`Row ${row}: the start date is after the due date.`, 'rows');
      const status = pick(r.status, STATUSES.map((s) => STATUS_LABEL[s]), STATUSES, 'TODO', row, 'status');
      return {
        title: r.title, description: r.description ?? '', status, priority: pick(r.priority, PRIORITY_LABEL, [0, 1, 2, 3], 0, row, 'priority'), label: pick(r.label, LABELS, LABELS, 'Planning', row, 'label'),
        assigneeId: r.assignee ? people.get(r.assignee)! : null, startDate: toDate(start), dueDate: toDate(due), completedOn: status === 'DONE' ? toDate(ctx.today) : null,
      };
    });
    await this.db.$transaction(async (tx) => {
      const { taskCounter } = await tx.project.update({ where: { id }, data: { taskCounter: { increment: data.length } } });
      const last = await tx.task.aggregate({ where: { projectId: id }, _max: { position: true } });
      const first = taskCounter - data.length;
      await tx.task.createMany({ data: data.map((d, i) => ({ ...d, workspaceId: ctx.workspaceId, projectId: id, number: first + i + 1, position: (last._max.position ?? 0) + (i + 1) * 1024 })) });
    });
    await this.history.activity(ctx, { project, text: `imported ${data.length} tasks into`, share: true });
    await this.live.projectChanged(ctx.workspaceId, id);
    return { imported: data.length };
  }
}
