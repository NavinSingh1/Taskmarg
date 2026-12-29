import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { LABELS } from '@trestle/shared';
import { Context, type Ctx } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { conflict } from '../common/errors.js';
import { Id, OneOf, Text } from '../common/fields.js';
import { PrismaService } from '../common/prisma.service.js';

class SaveFilterDto {
  @Text({ min: 1, max: 40 }) name: string;
  @Text({ max: 100, optional: true }) q?: string;
  @Id({ optional: true }) assigneeId?: string;
  @OneOf([0, 1, 2, 3], { optional: true }) priority?: number;
  @OneOf(LABELS, { optional: true }) label?: string;
}

@ApiTags('Saved filters')
@Controller('workspaces/:ws/filters')
@UseGuards(WorkspaceGuard)
export class FiltersController {
  constructor(private readonly db: PrismaService) {}

  @Get() @ApiOperation({ summary: 'My saved filters' })
  list(@Context() ctx: Ctx) { return this.db.savedFilter.findMany({ where: { workspaceId: ctx.workspaceId, userId: ctx.user.id }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, query: true } }); }

  @Post() @ApiOperation({ summary: 'Save the current filter' })
  async save(@Context() ctx: Ctx, @Body() { name, ...query }: SaveFilterDto) {
    if ((await this.db.savedFilter.count({ where: { workspaceId: ctx.workspaceId, userId: ctx.user.id } })) >= 20) throw conflict('too_many', 'You can keep up to 20 saved filters.');
    return this.db.savedFilter.create({ data: { workspaceId: ctx.workspaceId, userId: ctx.user.id, name, query: { ...query } }, select: { id: true, name: true, query: true } });
  }

  @Delete(':id') @HttpCode(204) @ApiOperation({ summary: 'Delete a saved filter' })
  async remove(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string) { await this.db.savedFilter.deleteMany({ where: { id, workspaceId: ctx.workspaceId, userId: ctx.user.id } }); }
}
