import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PEOPLE_COLORS, PLAN_INFO, ROLE_LABEL, countOwners, grantableRoles, mayChangeMember, mayLead, roleName, rolesFor } from '@trestle/shared';
import { AccessService } from '../access/access.service.js';
import type { Ctx, Person } from '../access/context.js';
import { BillingService } from '../billing/billing.service.js';
import { conflict, forbidden, notFound } from '../common/errors.js';
import { PrismaService } from '../common/prisma.service.js';
import { env } from '../config/env.js';
import { HistoryService } from '../insights/history.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type { InviteDto, UpdateMemberDto } from './members.dto.js';

const INVITE_DAYS = 7;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class MembersService {
  constructor(private readonly db: PrismaService, private readonly access: AccessService, private readonly history: HistoryService, private readonly jobs: JobsService, private readonly live: RealtimeService, private readonly billing: BillingService) {}

  async list(workspaceId: string) {
    const rows = await this.db.membership.findMany({ where: { workspaceId }, include: { user: { select: { id: true, name: true, email: true } } }, orderBy: [{ role: 'desc' }, { createdAt: 'asc' }] });
    return rows.map((m) => ({ ...m.user, role: m.role, jobTitle: m.jobTitle, color: m.color }));
  }

  async update(ctx: Ctx, userId: string, dto: UpdateMemberDto) {
    const target = await this.access.requireMember(ctx.workspaceId, userId);
    const isSelf = userId === ctx.user.id;
    const owners = await this.owners(ctx.workspaceId);
    if (dto.jobTitle !== undefined && !isSelf && !mayChangeMember(ctx.role, target.role, owners)) throw forbidden();
    if (dto.role && dto.role !== target.role) {
      if (!rolesFor(ctx.role, target.role, owners).includes(dto.role)) throw forbidden(isSelf && ['ADMIN', 'FOUNDER'].includes(target.role) && !mayChangeMember(ctx.role, target.role, owners) ? `You are the only ${roleName(target.role)}. Give someone else this role first.` : undefined);
      const { user } = await this.db.membership.findUniqueOrThrow({ where: { workspaceId_userId: { workspaceId: ctx.workspaceId, userId } }, include: { user: true } });
      await this.history.audit(ctx, 'member.role_changed', `${user.name}: ${ROLE_LABEL[target.role]} to ${ROLE_LABEL[dto.role]}`);
    }
    await this.db.membership.update({ where: { workspaceId_userId: { workspaceId: ctx.workspaceId, userId } }, data: dto });
    this.live.toWorkspace(ctx.workspaceId, { type: 'workspace' });
  }

  /** Ends someone's access. Their tasks stay and become unassigned, and projects they led move to the person removing them, or to a founder or admin when that person cannot lead projects. */
  async remove(ctx: Ctx, userId: string) {
    const target = await this.access.requireMember(ctx.workspaceId, userId);
    if (userId === ctx.user.id || !mayChangeMember(ctx.role, target.role, await this.owners(ctx.workspaceId))) throw forbidden(userId === ctx.user.id ? 'You cannot remove yourself.' : undefined);
    const { name } = await this.db.user.findUniqueOrThrow({ where: { id: userId } });
    const { workspaceId } = ctx;
    const leadId = mayLead(ctx.role) ? ctx.user.id : (await this.db.membership.findFirstOrThrow({ where: { workspaceId, role: { in: ['ADMIN', 'FOUNDER'] } }, orderBy: [{ role: 'desc' }, { createdAt: 'asc' }] })).userId;
    await this.db.$transaction([
      this.db.task.updateMany({ where: { workspaceId, assigneeId: userId }, data: { assigneeId: null } }),
      this.db.project.updateMany({ where: { workspaceId, leadId: userId }, data: { leadId } }),
      this.db.projectMember.deleteMany({ where: { userId, project: { workspaceId } } }),
      this.db.channelMember.deleteMany({ where: { userId, channel: { workspaceId } } }),
      this.db.notification.deleteMany({ where: { workspaceId, userId } }),
      this.db.savedFilter.deleteMany({ where: { workspaceId, userId } }),
      // Their working days stay on record. One that is still open ends now.
      this.db.attendance.updateMany({ where: { workspaceId, userId, clockOut: null }, data: { clockOut: new Date() } }),
      this.db.membership.delete({ where: { workspaceId_userId: { workspaceId, userId } } }),
    ]);
    await this.history.audit(ctx, 'member.removed', name);
    await this.live.disconnect(workspaceId, userId);
    this.live.toWorkspace(workspaceId, { type: 'workspace' });
    await this.billing.syncSeats(workspaceId);
  }

  invitations(ctx: Ctx) {
    return this.db.invitation.findMany({ where: { workspaceId: ctx.workspaceId, acceptedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' }, select: { id: true, email: true, name: true, role: true, expiresAt: true } });
  }

  /** Creates a one-time link and emails it. The link is returned once so it can also be shared by hand. */
  async invite(ctx: Ctx, dto: InviteDto) {
    if (ctx.isDemo) throw forbidden('This is the shared demo. Create your own workspace to add people.');
    if (!grantableRoles(ctx.role, await this.owners(ctx.workspaceId)).includes(dto.role)) throw forbidden(`Your role cannot add people as ${roleName(dto.role)}.`);
    if (await this.db.membership.findFirst({ where: { workspaceId: ctx.workspaceId, user: { email: dto.email } } })) throw conflict('already_member', 'This person is already in the workspace.');
    await this.db.invitation.deleteMany({ where: { workspaceId: ctx.workspaceId, email: dto.email, acceptedAt: null } });
    await this.requireSeat(ctx.workspaceId, ctx.plan, true);

    const token = randomBytes(32).toString('base64url');
    const invitation = await this.db.invitation.create({ data: { workspaceId: ctx.workspaceId, email: dto.email, name: dto.name ?? '', role: dto.role, jobTitle: dto.jobTitle ?? '', tokenHash: hash(token), invitedById: ctx.user.id, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) } });
    const url = `${env.webUrl}/invite/${token}`;
    await this.jobs.add('mail', { to: dto.email, subject: `${ctx.user.name} invited you to ${ctx.workspaceName}`, text: `Hello${dto.name ? ` ${dto.name}` : ''},\n\n${ctx.user.name} invited you to join ${ctx.workspaceName} on Taskmarg as ${ROLE_LABEL[dto.role]}.\n\nJoin here:\n${url}\n\nThe link works for ${INVITE_DAYS} days.` });
    await this.history.audit(ctx, 'member.invited', `${dto.email} as ${ROLE_LABEL[dto.role]}`);
    return { id: invitation.id, url };
  }

  async cancelInvitation(ctx: Ctx, id: string) {
    const invitation = await this.db.invitation.findFirst({ where: { id, workspaceId: ctx.workspaceId, acceptedAt: null } });
    if (!invitation) throw notFound('Invitation');
    if (!grantableRoles(ctx.role, await this.owners(ctx.workspaceId)).includes(invitation.role)) throw forbidden();
    await this.db.invitation.delete({ where: { id } });
  }

  async preview(token: string) {
    const i = await this.pending(token);
    return { workspaceName: i.workspace.name, email: i.email, name: i.name, role: i.role, hasAccount: !!(await this.db.user.findUnique({ where: { email: i.email }, select: { id: true } })) };
  }

  async accept(person: Person, token: string) {
    const i = await this.pending(token);
    if (i.email !== person.email.toLowerCase()) throw forbidden(`This invitation is for ${i.email}. Log in with that email to accept it.`);
    await this.requireSeat(i.workspaceId, i.workspace.plan, false);
    const count = await this.db.membership.count({ where: { workspaceId: i.workspaceId } });
    await this.db.$transaction(async (tx) => {
      const { count: claimed } = await tx.invitation.updateMany({ where: { id: i.id, acceptedAt: null }, data: { acceptedAt: new Date() } });
      if (!claimed) throw notFound('Invitation');
      await tx.membership.upsert({ where: { workspaceId_userId: { workspaceId: i.workspaceId, userId: person.id } }, create: { workspaceId: i.workspaceId, userId: person.id, role: i.role, jobTitle: i.jobTitle || ROLE_LABEL[i.role], color: PEOPLE_COLORS[count % PEOPLE_COLORS.length]! }, update: {} });
    });
    this.live.toWorkspace(i.workspaceId, { type: 'workspace' });
    await this.billing.syncSeats(i.workspaceId);
    return { workspaceId: i.workspaceId };
  }

  private async pending(token: string) {
    const invitation = await this.db.invitation.findUnique({ where: { tokenHash: hash(token) }, include: { workspace: true } });
    if (!invitation || invitation.acceptedAt || invitation.expiresAt < new Date()) throw notFound('Invitation');
    return invitation;
  }
  private async owners(workspaceId: string) {
    return countOwners(await this.db.membership.findMany({ where: { workspaceId, role: { in: ['ADMIN', 'FOUNDER'] } }, select: { role: true } }));
  }
  private async requireSeat(workspaceId: string, plan: Ctx['plan'], countInvitations: boolean) {
    const limit = PLAN_INFO[plan].members;
    if (limit === null) return;
    const used = (await this.db.membership.count({ where: { workspaceId } })) + (countInvitations ? await this.db.invitation.count({ where: { workspaceId, acceptedAt: null, expiresAt: { gt: new Date() } } }) : 0);
    if (used >= limit) throw conflict('plan_limit', `The ${PLAN_INFO[plan].label} plan includes ${limit} people. Upgrade to add more.`);
  }
}
