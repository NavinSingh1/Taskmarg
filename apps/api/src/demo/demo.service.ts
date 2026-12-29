import { createHmac } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { DEMO_LOGIN, type PersonKey, SAMPLE_PEOPLE as PEOPLE, SAMPLE_PROJECTS as PROJECTS, SAMPLE_STEPS as STEP_NAMES, SAMPLE_TASKS as TASKS, type Role } from '@trestle/shared';
import { AUTH } from '../auth/auth.module.js';
import type { Auth } from '../auth/auth.js';
import { directKey } from '../chat/chat.service.js';
import { addDays, isWeekend, toDate, toDay } from '../common/dates.js';
import { PrismaService } from '../common/prisma.service.js';
import { env } from '../config/env.js';
import { ACTIVITY, COMMENTS, DESCRIPTIONS, MESSAGES, NOTICES } from './demo.data.js';

export const DEMO_DOMAIN = 'demo.taskmarg.example';
const demoEmail = (key: string) => `${key}@${DEMO_DOMAIN}`;
/** Nobody types this password. It is derived from AUTH_SECRET and used only by the demo button. */
const demoPassword = (key: string) => createHmac('sha256', env.authSecret).update(`demo:${key}`).digest('base64url');
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
const workday = (day: string) => (!isWeekend(day) ? day : toDate(day).getUTCDay() === 6 ? addDays(day, -1) : addDays(day, 1));

/** The shared sample company. It is rebuilt every night and by `npm run db:seed`. */
@Injectable()
export class DemoService {
  private readonly log = new Logger('Demo');
  constructor(private readonly db: PrismaService, @Inject(AUTH) private readonly auth: Auth) {}

  async login(role: Role) {
    const workspace = await this.db.workspace.findFirst({ where: { isDemo: true }, select: { id: true } });
    const workspaceId = workspace?.id ?? (await this.reset());
    const key = DEMO_LOGIN[role];
    const res = await this.auth.api.signInEmail({ body: { email: demoEmail(key), password: demoPassword(key) }, asResponse: true });
    if (!res.ok) throw new Error('The demo account could not be opened. Run "npm run db:seed".');
    return { cookies: res.headers.getSetCookie(), workspaceId };
  }

  async reset(): Promise<string> {
    const ids = await this.people();
    const today = toDay(new Date());
    const id = (key: PersonKey) => ids.get(key)!;

    const workspaceId = await this.db.$transaction(async (tx) => {
      const old = (await tx.workspace.findMany({ where: { isDemo: true }, select: { id: true } })).map((w) => w.id);
      for (const table of ['notification', 'activity', 'savedFilter', 'invoice', 'auditLog'] as const) await (tx[table] as typeof tx.notification).deleteMany({ where: { workspaceId: { in: old } } });
      await tx.workspace.deleteMany({ where: { id: { in: old } } });

      const ws = await tx.workspace.create({
        data: {
          name: 'Northwind Studio', plan: 'BUSINESS', isDemo: true,
          memberships: { create: Object.entries(PEOPLE).map(([key, p]) => ({ userId: id(key as PersonKey), role: p.role, jobTitle: p.jobTitle, color: p.color })) },
        },
      });
      const channels = new Map<string, string>();
      for (const type of ['ANNOUNCEMENTS', 'GENERAL'] as const) channels.set(type.toLowerCase(), (await tx.channel.create({ data: { workspaceId: ws.id, type } })).id);
      const projects = new Map<string, string>();
      for (const [i, p] of PROJECTS.entries()) {
        const row = await tx.project.create({ data: { workspaceId: ws.id, key: p.key, name: p.name, color: p.color, about: p.about, isPrivate: p.isPrivate ?? false, leadId: id(p.lead), taskCounter: TASKS.filter((t) => t[0] === p.key).length, createdAt: ago(90_000 - i), channel: { create: { workspaceId: ws.id, type: 'PROJECT' } } }, include: { channel: true } });
        projects.set(p.key, row.id);
        channels.set(p.key, row.channel!.id);
      }

      const tasks = new Map<string, { id: string; projectId: string }>();
      const counts = new Map<string, number>();
      for (const [i, [key, status, title, who, priority, start, due, label, done, total, waitsFor]] of TASKS.entries()) {
        const number = (counts.get(key) ?? 0) + 1;
        counts.set(key, number);
        const dueDay = workday(addDays(today, due));
        const startDay = [workday(addDays(today, start)), dueDay].sort()[0]!;
        const finished = [addDays(dueDay, (i % 4) - 1), addDays(today, -1)].sort()[0]!;
        const task = await tx.task.create({
          data: {
            workspaceId: ws.id, projectId: projects.get(key)!, number, title, status, priority, label, description: DESCRIPTIONS[`${key}-${number}`] ?? '', startDate: toDate(startDay), dueDate: toDate(dueDay), position: number * 1024, assigneeId: id(who),
            dependsOnId: waitsFor === undefined ? null : tasks.get(`${key}-${waitsFor + 1}`)!.id, completedOn: status === 'DONE' ? toDate(finished) : null,
            steps: { create: STEP_NAMES.slice(0, total).map((text, position) => ({ text, position, done: position < done })) },
          },
        });
        tasks.set(`${key}-${number}`, task);
      }

      await tx.comment.createMany({ data: COMMENTS.map(([task, who, body, m]) => ({ taskId: tasks.get(task)!.id, authorId: id(who), body, createdAt: ago(m) })) });
      await tx.activity.createMany({ data: ACTIVITY.map(([who, text, task, m]) => ({ workspaceId: ws.id, projectId: tasks.get(task)!.projectId, taskId: tasks.get(task)!.id, actorId: id(who), text, createdAt: ago(m) })) });
      await tx.notification.createMany({ data: NOTICES.map(([to, actor, type, text, task, m, read]) => ({ workspaceId: ws.id, userId: id(to), actorId: id(actor), type, text, taskId: tasks.get(task)!.id, createdAt: ago(m), readAt: read ? new Date() : null })) });
      for (const [where, who, body, m] of MESSAGES) {
        let channelId = typeof where === 'string' ? channels.get(where) : channels.get(where.join());
        if (!channelId) {
          channelId = (await tx.channel.create({ data: { workspaceId: ws.id, type: 'DIRECT', directKey: directKey(id((where as PersonKey[])[0]!), id((where as PersonKey[])[1]!)) } })).id;
          channels.set((where as PersonKey[]).join(), channelId);
        }
        await tx.message.create({ data: { channelId, authorId: id(who), body, createdAt: ago(m) } });
      }
      // Most of the conversation counts as read, so only the newest messages show as new.
      const people = [...ids.values()];
      await tx.channelRead.createMany({ data: [...channels].filter(([k]) => !k.includes(',')).flatMap(([, channelId]) => people.map((userId) => ({ channelId, userId, readAt: ago(60) }))) });
      return ws.id;
    }, { timeout: 60_000 });
    this.log.log('Demo company rebuilt');
    return workspaceId;
  }

  /** Creates the demo logins once. Their password changes with AUTH_SECRET, so it is refreshed when it no longer fits. */
  private async people(): Promise<Map<PersonKey, string>> {
    const ids = new Map<PersonKey, string>();
    const context = await this.auth.$context;
    for (const [key, person] of Object.entries(PEOPLE) as [PersonKey, (typeof PEOPLE)[PersonKey]][]) {
      const existing = await this.db.user.findUnique({ where: { email: demoEmail(key) } });
      if (existing) {
        await this.db.user.update({ where: { id: existing.id }, data: { name: person.name } });
        await this.db.account.updateMany({ where: { userId: existing.id, providerId: 'credential' }, data: { password: await context.password.hash(demoPassword(key)) } });
        ids.set(key, existing.id);
      } else {
        const created = await this.auth.api.signUpEmail({ body: { name: person.name, email: demoEmail(key), password: demoPassword(key) } });
        ids.set(key, created.user.id);
      }
    }
    return ids;
  }
}
