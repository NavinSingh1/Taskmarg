import { Injectable } from '@nestjs/common';
import { DEFAULT_PREFS, type NotificationPrefs, type NotificationType } from '@trestle/shared';
import type { Ctx } from '../access/context.js';
import { env } from '../config/env.js';
import { PrismaService } from '../common/prisma.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';

export const readPrefs = (value: unknown): NotificationPrefs => {
  const saved = (value ?? {}) as Partial<NotificationPrefs>;
  return Object.fromEntries(Object.entries(DEFAULT_PREFS).map(([k, v]) => [k, { ...v, ...saved[k as NotificationType] }])) as NotificationPrefs;
};

export interface Notice {
  workspaceId: string;
  to: (string | null | undefined)[];
  type: NotificationType;
  /** Reads after the actor's name, for example "assigned you to Build page". */
  text: string;
  actor?: { id: string; name: string };
  taskId?: string;
  channelId?: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly db: PrismaService, private readonly jobs: JobsService, private readonly live: RealtimeService) {}

  /** Creates in-app notifications and emails, following each person's own settings. Never notifies the actor. */
  async send({ workspaceId, to, type, text, actor, taskId, channelId }: Notice) {
    const ids = [...new Set(to)].filter((id): id is string => !!id && id !== actor?.id);
    if (!ids.length) return;
    const people = await this.db.membership.findMany({ where: { workspaceId, userId: { in: ids } }, include: { user: true, workspace: { select: { name: true, isDemo: true } } } });
    const inApp = people.filter((p) => readPrefs(p.prefs)[type].inApp);
    if (inApp.length) {
      await this.db.notification.createMany({ data: inApp.map((p) => ({ workspaceId, userId: p.userId, actorId: actor?.id ?? null, type, text, taskId: taskId ?? null, channelId: channelId ?? null })) });
      this.live.toUsers(workspaceId, inApp.map((p) => p.userId), { type: 'notification' });
    }
    for (const p of people) {
      if (p.workspace.isDemo || !readPrefs(p.prefs)[type].email) continue;
      const path = taskId ? `/app/tasks?task=${taskId}` : channelId ? `/app/chat/${channelId}` : '/app/inbox';
      await this.jobs.add('mail', { to: p.user.email, subject: `${p.workspace.name}: ${actor ? `${actor.name} ` : ''}${text}`.slice(0, 180), text: `Hello ${p.user.name},\n\n${actor ? `${actor.name} ` : ''}${text}.\n\nOpen it: ${env.webUrl}${path}\n\nYou can change these emails in Settings, Notifications.` });
    }
  }

  async list(ctx: Ctx, unreadOnly: boolean, page: number) {
    const where = { workspaceId: ctx.workspaceId, userId: ctx.user.id, ...(unreadOnly ? { readAt: null } : {}) };
    const size = 30;
    const [items, total, unread] = await Promise.all([
      this.db.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * size, take: size, include: { actor: { select: { id: true, name: true } } } }),
      this.db.notification.count({ where }),
      this.db.notification.count({ where: { ...where, readAt: null } }),
    ]);
    return { items: items.map((n) => ({ id: n.id, type: n.type, text: n.text, taskId: n.taskId, channelId: n.channelId, actor: n.actor, read: !!n.readAt, createdAt: n.createdAt })), page, pages: Math.max(1, Math.ceil(total / size)), total, unread };
  }

  async markRead(ctx: Ctx, ids?: string[]) {
    await this.db.notification.updateMany({ where: { workspaceId: ctx.workspaceId, userId: ctx.user.id, readAt: null, ...(ids ? { id: { in: ids } } : {}) }, data: { readAt: new Date() } });
    this.live.toUsers(ctx.workspaceId, [ctx.user.id], { type: 'notification' });
  }

  async prefs(ctx: Ctx) {
    const m = await this.db.membership.findUniqueOrThrow({ where: { workspaceId_userId: { workspaceId: ctx.workspaceId, userId: ctx.user.id } } });
    return readPrefs(m.prefs);
  }
  async setPref(ctx: Ctx, type: NotificationType, channel: 'inApp' | 'email', on: boolean) {
    const prefs = await this.prefs(ctx);
    prefs[type][channel] = on;
    await this.db.membership.update({ where: { workspaceId_userId: { workspaceId: ctx.workspaceId, userId: ctx.user.id } }, data: { prefs } });
    return prefs;
  }
}
