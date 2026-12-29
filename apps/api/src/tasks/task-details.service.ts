import { Injectable } from '@nestjs/common';
import { AccessService } from '../access/access.service.js';
import type { Ctx } from '../access/context.js';
import { conflict, forbidden, invalid, notFound } from '../common/errors.js';
import { findMentions } from '../common/mentions.js';
import { PrismaService } from '../common/prisma.service.js';
import { HistoryService } from '../insights/history.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { StorageService } from '../files/storage.service.js';
import { checkFiles, storeFiles } from '../files/uploads.js';
import type { UpdateStepDto } from './tasks.dto.js';

/** Steps and comments inside a task. */
@Injectable()
export class TaskDetailsService {
  constructor(private readonly db: PrismaService, private readonly access: AccessService, private readonly history: HistoryService, private readonly notifications: NotificationsService, private readonly live: RealtimeService, private readonly storage: StorageService) {}

  private async workable(ctx: Ctx, taskId: string) {
    const { task, works } = await this.access.task(ctx, taskId);
    if (!works) throw forbidden('You can only update tasks assigned to you.');
    return task;
  }

  async addStep(ctx: Ctx, taskId: string, text: string) {
    const task = await this.workable(ctx, taskId);
    const count = await this.db.taskStep.count({ where: { taskId } });
    if (count >= 100) throw conflict('too_many', 'A task can have up to 100 steps.');
    const step = await this.db.taskStep.create({ data: { taskId, text, position: count } });
    await this.live.projectChanged(ctx.workspaceId, task.projectId);
    return step;
  }

  async updateStep(ctx: Ctx, taskId: string, stepId: string, dto: UpdateStepDto) {
    const task = await this.workable(ctx, taskId);
    const { count } = await this.db.taskStep.updateMany({ where: { id: stepId, taskId }, data: dto });
    if (!count) throw notFound('Step');
    await this.live.projectChanged(ctx.workspaceId, task.projectId);
  }

  async removeStep(ctx: Ctx, taskId: string, stepId: string) {
    const task = await this.workable(ctx, taskId);
    await this.db.taskStep.deleteMany({ where: { id: stepId, taskId } });
    await this.live.projectChanged(ctx.workspaceId, task.projectId);
  }

  async comment(ctx: Ctx, taskId: string, body: string, uploads: Express.Multer.File[] = []) {
    const { task } = await this.access.task(ctx, taskId);
    if (!body && !uploads.length) throw invalid('Write a comment or attach a file.', 'body');
    const files = await checkFiles(this.db, ctx, uploads);
    const keys = await storeFiles(this.storage, `${ctx.workspaceId}/${taskId}`, files);
    const comment = await this.db.comment.create({
      data: {
        taskId, authorId: ctx.user.id, body,
        // Files sent with a comment are also the task's files, so they show in the task and the project's Files tab.
        files: { create: files.map((f, i) => ({ workspaceId: ctx.workspaceId, projectId: task.projectId, taskId, uploaderId: ctx.user.id, fileName: f.fileName, mimeType: f.mimeType, size: f.size, storageKey: keys[i]! })) },
      },
      include: { files: { select: { id: true, fileName: true, mimeType: true, size: true } } },
    });
    await this.history.activity(ctx, { project: task.project, task, text: 'commented on' });

    // Only people who can open the task are told about it.
    const audience = new Set(await this.access.audience(task.projectId));
    const people = await this.db.user.findMany({ where: { id: { in: [...audience] } }, select: { id: true, name: true } });
    const mentioned = findMentions(body, people);
    const earlier = await this.db.comment.findMany({ where: { taskId }, distinct: ['authorId'], select: { authorId: true } });
    const others = [task.assigneeId, ...earlier.map((c) => c.authorId)].filter((id): id is string => !!id && audience.has(id) && !mentioned.includes(id));
    const base = { workspaceId: ctx.workspaceId, actor: ctx.user, taskId };
    await this.notifications.send({ ...base, to: mentioned, type: 'MENTION', text: `mentioned you in ${task.title}` });
    await this.notifications.send({ ...base, to: others, type: 'COMMENT', text: `commented on ${task.title}` });
    await this.live.projectChanged(ctx.workspaceId, task.projectId);
    return comment;
  }

  async removeComment(ctx: Ctx, taskId: string, commentId: string) {
    const { task, manages } = await this.access.task(ctx, taskId);
    const comment = await this.db.comment.findFirst({ where: { id: commentId, taskId } });
    if (!comment) throw notFound('Comment');
    if (comment.authorId !== ctx.user.id && !manages) throw forbidden('You can only delete your own comments.');
    const files = await this.db.attachment.findMany({ where: { commentId }, select: { storageKey: true } });
    await this.db.comment.delete({ where: { id: commentId } }); // its files go with it
    await Promise.all(files.map((f) => this.storage.remove(f.storageKey).catch(() => {})));
    await this.live.projectChanged(ctx.workspaceId, task.projectId);
  }
}
