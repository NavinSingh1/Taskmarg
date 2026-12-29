import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AccessService } from '../access/access.service.js';
import { Context, type Ctx } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { ChatService } from '../chat/chat.service.js';
import { Text } from '../common/fields.js';
import { PrismaService } from '../common/prisma.service.js';
import { TasksService } from '../tasks/tasks.service.js';

class SearchQuery { @Text({ min: 1, max: 100 }) q: string; }

@ApiTags('Search')
@Controller('workspaces/:ws/search')
@UseGuards(WorkspaceGuard)
export class SearchController {
  constructor(private readonly db: PrismaService, private readonly access: AccessService, private readonly tasks: TasksService, private readonly chat: ChatService) {}

  @Get() @ApiOperation({ summary: 'Find tasks, projects, people and chat messages' })
  async search(@Context() ctx: Ctx, @Query() { q }: SearchQuery) {
    const like = { contains: q, mode: 'insensitive' as const };
    const [tasks, projects, people, messages] = await Promise.all([
      this.tasks.list(ctx, { q, pageSize: 12 }),
      this.db.project.findMany({ where: { AND: [this.access.visibleProjects(ctx), { name: like }] }, take: 6, select: { id: true, name: true, key: true } }),
      this.db.membership.findMany({ where: { workspaceId: ctx.workspaceId, userId: { not: ctx.user.id }, user: { name: like } }, take: 6, select: { user: { select: { id: true, name: true } } } }),
      this.chat.search(ctx, q),
    ]);
    return { tasks: tasks.items.map((t) => ({ id: t.id, code: t.code, title: t.title })), projects, people: people.map((p) => p.user), messages };
  }
}
