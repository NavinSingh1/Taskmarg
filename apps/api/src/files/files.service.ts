import { Injectable } from '@nestjs/common';
import { AccessService } from '../access/access.service.js';
import type { Ctx } from '../access/context.js';
import { forbidden, invalid, notFound } from '../common/errors.js';
import { PrismaService } from '../common/prisma.service.js';
import { HistoryService } from '../insights/history.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { StorageService } from './storage.service.js';
import { checkFiles, storeFiles } from './uploads.js';


@Injectable()
export class FilesService {
  constructor(private readonly db: PrismaService, private readonly access: AccessService, private readonly storage: StorageService, private readonly history: HistoryService, private readonly live: RealtimeService) {}

  async listForProject(ctx: Ctx, projectId: string) {
    await this.access.project(ctx, projectId);
    return this.db.attachment.findMany({ where: { projectId, task: { deletedAt: null } }, orderBy: { createdAt: 'desc' }, take: 200, select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true, uploaderId: true, task: { select: { id: true, title: true } } } });
  }

  async upload(ctx: Ctx, taskId: string, file?: Express.Multer.File) {
    if (!file) throw invalid('Choose a file.', 'file');
    const { task } = await this.access.task(ctx, taskId);
    const [checked] = await checkFiles(this.db, ctx, [file]);
    const { fileName, mimeType, size } = checked!;
    const [storageKey] = await storeFiles(this.storage, `${ctx.workspaceId}/${taskId}`, [checked!]);
    const saved = await this.db.attachment.create({ data: { workspaceId: ctx.workspaceId, projectId: task.projectId, taskId, uploaderId: ctx.user.id, fileName, mimeType, size, storageKey: storageKey! } });
    await this.history.activity(ctx, { project: task.project, task, text: `added ${fileName} to` });
    await this.live.projectChanged(ctx.workspaceId, task.projectId);
    return { id: saved.id, fileName, size: saved.size };
  }

  async open(ctx: Ctx, id: string) {
    const file = await this.db.attachment.findFirst({ where: { id, workspaceId: ctx.workspaceId, task: this.access.visibleTasks(ctx) } });
    if (!file) throw notFound('File');
    return { file, stream: await this.storage.open(file.storageKey) };
  }

  async remove(ctx: Ctx, id: string) {
    const file = await this.db.attachment.findFirst({ where: { id, workspaceId: ctx.workspaceId } });
    if (!file) throw notFound('File');
    const { task, manages } = await this.access.task(ctx, file.taskId);
    if (file.uploaderId !== ctx.user.id && !manages) throw forbidden('You can only delete files you added.');
    await this.db.attachment.delete({ where: { id } });
    await this.storage.remove(file.storageKey);
    await this.live.projectChanged(ctx.workspaceId, task.projectId);
  }
}
