import { Injectable } from '@nestjs/common';
import { ROLES, managesProject, seesAllAttendance, seesAllProjects, seesTeamAttendance, worksOnTask } from '@trestle/shared';
import { forbidden, notFound } from '../common/errors.js';
import { PrismaService } from '../common/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Ctx } from './context.js';

/**
 * Answers "may this person see or change this record?".
 * Every query for projects or tasks starts from one of these filters, so a record from another
 * workspace, or a project the person is not part of, is never returned.
 */
@Injectable()
export class AccessService {
  constructor(private readonly db: PrismaService) {}

  visibleProjects(ctx: Ctx): Prisma.ProjectWhereInput {
    const me = ctx.user.id;
    if (seesAllProjects(ctx.role)) return { workspaceId: ctx.workspaceId };
    return {
      workspaceId: ctx.workspaceId,
      OR: [{ leadId: me }, { members: { some: { userId: me } } }, { tasks: { some: { assigneeId: me, deletedAt: null } } }],
    };
  }

  visibleTasks(ctx: Ctx): Prisma.TaskWhereInput {
    return { workspaceId: ctx.workspaceId, deletedAt: null, project: this.visibleProjects(ctx) };
  }

  /** Conversations this person may read. Admins cannot read other people's direct messages or groups. */
  visibleChannels(ctx: Pick<Ctx, 'user' | 'workspaceId' | 'role'>): Prisma.ChannelWhereInput {
    const me = ctx.user.id;
    return {
      workspaceId: ctx.workspaceId,
      OR: [
        { type: { in: ['ANNOUNCEMENTS', 'GENERAL'] } },
        { type: 'PROJECT', project: this.visibleProjects(ctx as Ctx) },
        { type: 'DIRECT', OR: [{ directKey: { startsWith: `${me}~` } }, { directKey: { endsWith: `~${me}` } }] },
        { type: 'GROUP', members: { some: { userId: me } } },
      ],
    };
  }

  /** Working days this person may read: their own, plus the people in projects they lead, or everyone's. */
  visibleAttendance(ctx: Ctx): Prisma.AttendanceWhereInput {
    const { workspaceId } = ctx;
    const me = ctx.user.id;
    if (seesAllAttendance(ctx.role)) return { workspaceId };
    if (!seesTeamAttendance(ctx.role)) return { workspaceId, userId: me };
    const led = { workspaceId, leadId: me };
    return { workspaceId, OR: [{ userId: me }, { user: { projectLinks: { some: { project: led } } } }, { user: { assignedTasks: { some: { deletedAt: null, project: led } } } }] };
  }

  /** User ids that may see someone's working days. The same rule as above, seen from the other side. */
  async attendanceAudience(workspaceId: string, userId: string): Promise<string[]> {
    const [members, led] = await Promise.all([
      this.db.membership.findMany({ where: { workspaceId }, select: { userId: true, role: true } }),
      this.db.project.findMany({ where: { workspaceId, OR: [{ members: { some: { userId } } }, { tasks: { some: { assigneeId: userId, deletedAt: null } } }] }, select: { leadId: true } }),
    ]);
    const leads = new Set(led.map((p) => p.leadId));
    return members.filter((m) => m.userId === userId || seesAllAttendance(m.role) || (seesTeamAttendance(m.role) && leads.has(m.userId))).map((m) => m.userId);
  }

  async project(ctx: Ctx, id: string) {
    const project = await this.db.project.findFirst({ where: { AND: [{ id }, this.visibleProjects(ctx)] } });
    if (!project) throw notFound('Project');
    return project;
  }

  async managedProject(ctx: Ctx, id: string) {
    const project = await this.project(ctx, id);
    if (!managesProject(ctx.role, project.leadId === ctx.user.id)) throw forbidden('Only the project lead, managers, admins and founders can change this project.');
    return project;
  }

  async task(ctx: Ctx, id: string) {
    const task = await this.db.task.findFirst({ where: { AND: [{ id }, this.visibleTasks(ctx)] }, include: { project: true } });
    if (!task) throw notFound('Task');
    const isLead = task.project.leadId === ctx.user.id;
    return { task, manages: managesProject(ctx.role, isLead), works: worksOnTask(ctx.role, isLead, task.assigneeId === ctx.user.id) };
  }

  /** User ids that can see a project. Used to decide who receives live updates. */
  async audience(projectId: string): Promise<string[]> {
    const project = await this.db.project.findUnique({ where: { id: projectId }, select: { workspaceId: true, leadId: true, members: { select: { userId: true } } } });
    if (!project) return [];
    const [seniors, assignees, current] = await Promise.all([
      this.db.membership.findMany({ where: { workspaceId: project.workspaceId, role: { in: ROLES.filter(seesAllProjects) } }, select: { userId: true } }),
      this.db.task.findMany({ where: { projectId, deletedAt: null, assigneeId: { not: null } }, distinct: ['assigneeId'], select: { assigneeId: true } }),
      this.db.membership.findMany({ where: { workspaceId: project.workspaceId }, select: { userId: true } }),
    ]);
    const members = new Set(current.map((m) => m.userId));
    return [...new Set([project.leadId, ...project.members.map((m) => m.userId), ...seniors.map((m) => m.userId), ...assignees.map((t) => t.assigneeId)])].filter((id): id is string => !!id && members.has(id));
  }

  async requireMember(workspaceId: string, userId: string) {
    const membership = await this.db.membership.findUnique({ where: { workspaceId_userId: { workspaceId, userId } } });
    if (!membership) throw notFound('Person');
    return membership;
  }
}
