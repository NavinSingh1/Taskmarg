import { Injectable } from '@nestjs/common';
import { planHas } from '@trestle/shared';
import type { Ctx } from '../access/context.js';
import { PrismaService } from '../common/prisma.service.js';
import { JobsService } from '../jobs/jobs.service.js';

/** Keeps the activity feed that everyone sees and the audit log that admins see. */
@Injectable()
export class HistoryService {
  constructor(private readonly db: PrismaService, private readonly jobs: JobsService) {}

  /** `text` reads between the actor's name and the task title, for example "finished". */
  async activity(ctx: Ctx, entry: { project: { id: string; name: string; isPrivate: boolean }; task?: { id: string; title: string }; text: string; share?: boolean }) {
    const { project, task, text, share } = entry;
    await this.db.activity.create({ data: { workspaceId: ctx.workspaceId, projectId: project.id, taskId: task?.id ?? null, actorId: ctx.user.id, text } });
    if (share && !project.isPrivate && planHas(ctx.plan, 'slack')) await this.jobs.add('slack', { workspaceId: ctx.workspaceId, text: `${ctx.user.name} ${text} ${task ? `"${task.title}" in ${project.name}` : project.name}` });
  }

  async audit(ctx: Ctx, action: string, detail = '') {
    await this.db.auditLog.create({ data: { workspaceId: ctx.workspaceId, actorId: ctx.user.id, actorName: ctx.user.name, action, detail: detail.slice(0, 500) } });
  }
}
