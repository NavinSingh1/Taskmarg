import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { toDate, toDay } from '../common/dates.js';
import { PrismaService } from '../common/prisma.service.js';
import { env } from '../config/env.js';
import { DemoService } from '../demo/demo.service.js';
import { SlackService } from '../integrations/slack.service.js';
import { MailService } from '../mail/mail.service.js';
import { NotificationsService, readPrefs } from '../notifications/notifications.service.js';
import { JobsService } from './jobs.service.js';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What each background job does. */
@Injectable()
export class ScheduleService implements OnApplicationBootstrap {
  private readonly log = new Logger('Schedule');
  constructor(private readonly jobs: JobsService, private readonly db: PrismaService, private readonly mail: MailService, private readonly slack: SlackService, private readonly notifications: NotificationsService, private readonly demo: DemoService) {}

  async onApplicationBootstrap() {
    this.jobs.handle('mail', (m) => this.mail.send(m));
    this.jobs.handle('slack', async ({ workspaceId, text }) => void (await this.slack.post(workspaceId, text)));
    this.jobs.handle('morning', () => this.morning());
    this.jobs.handle('purge', () => this.purge());
    await this.jobs.start();
  }

  /** Reminders for tasks due today or late, and the optional daily summary. */
  async morning(today = new Date().toLocaleDateString('sv-SE', { timeZone: env.jobTimezone })) {
    const members = await this.db.membership.findMany({ where: { workspace: { isDemo: false } }, include: { user: true, workspace: { select: { name: true } } } });
    for (const m of members) {
      const tasks = await this.db.task.findMany({ where: { workspaceId: m.workspaceId, assigneeId: m.userId, deletedAt: null, status: { not: 'DONE' }, dueDate: { lte: toDate(today) } }, orderBy: { dueDate: 'asc' }, select: { id: true, title: true, dueDate: true } });
      const dueToday = tasks.filter((t) => toDay(t.dueDate) === today);
      for (const t of dueToday) await this.notifications.send({ workspaceId: m.workspaceId, to: [m.userId], type: 'DUE', taskId: t.id, text: `${t.title} is due today` });
      const prefs = readPrefs(m.prefs).DIGEST;
      if (!tasks.length || (!prefs.inApp && !prefs.email)) continue;
      const late = tasks.length - dueToday.length;
      const summary = `Today: ${plural(dueToday.length, 'task')} due and ${plural(late, 'late task')}`;
      await this.notifications.send({ workspaceId: m.workspaceId, to: [m.userId], type: 'DIGEST', text: summary });
    }
    this.log.log(`Morning reminders sent for ${plural(members.length, 'person')}`.replace('persons', 'people'));
  }

  /** Removes tasks deleted more than 30 days ago, old sessions and used-up invitations, and refreshes the demo. */
  async purge() {
    const monthAgo = new Date(Date.now() - 30 * 86_400_000);
    const now = new Date();
    const [tasks] = await this.db.$transaction([
      this.db.task.deleteMany({ where: { deletedAt: { lt: monthAgo } } }),
      this.db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
      this.db.verification.deleteMany({ where: { expiresAt: { lt: now } } }),
      this.db.invitation.deleteMany({ where: { acceptedAt: null, expiresAt: { lt: monthAgo } } }),
    ]);
    if (env.demoMode) await this.demo.reset();
    this.log.log(`Clean-up removed ${plural(tasks.count, 'task')}`);
  }
}
