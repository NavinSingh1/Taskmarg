import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Context, type Ctx } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { TaskDetailsService } from './task-details.service.js';
import { env } from '../config/env.js';
import { MAX_FILES } from '../files/uploads.js';
import { CommentDto, CommentFilesDto, CreateTaskDto, ListTasksDto, MoveTaskDto, StepDto, UpdateStepDto, UpdateTaskDto } from './tasks.dto.js';
import { TasksService } from './tasks.service.js';

const uuid = ParseUUIDPipe;

@ApiTags('Tasks')
@Controller('workspaces/:ws/tasks')
@UseGuards(WorkspaceGuard)
export class TasksController {
  constructor(private readonly tasks: TasksService, private readonly details: TaskDetailsService) {}

  @Get() @ApiOperation({ summary: 'Tasks I can see, with filters, sorting and pages' })
  list(@Context() ctx: Ctx, @Query() q: ListTasksDto) { return this.tasks.list(ctx, q); }

  @Post() @ApiOperation({ summary: 'Create a task (project lead, manager, admin)' })
  create(@Context() ctx: Ctx, @Body() dto: CreateTaskDto) { return this.tasks.create(ctx, dto); }

  @Get(':id') @ApiOperation({ summary: 'One task with steps, comments, files and history' })
  detail(@Context() ctx: Ctx, @Param('id', uuid) id: string) { return this.tasks.detail(ctx, id); }

  @Patch(':id') @ApiOperation({ summary: 'Change a task. Assignees may change status and description only.' })
  update(@Context() ctx: Ctx, @Param('id', uuid) id: string, @Body() dto: UpdateTaskDto) { return this.tasks.update(ctx, id, dto); }

  @Post(':id/move') @HttpCode(200) @ApiOperation({ summary: 'Move a card to a column and position' })
  move(@Context() ctx: Ctx, @Param('id', uuid) id: string, @Body() dto: MoveTaskDto) { return this.tasks.move(ctx, id, dto); }

  @Delete(':id') @HttpCode(204) @ApiOperation({ summary: 'Delete a task. It can be restored for 30 days.' })
  remove(@Context() ctx: Ctx, @Param('id', uuid) id: string) { return this.tasks.remove(ctx, id); }

  @Post(':id/restore') @HttpCode(204) @ApiOperation({ summary: 'Bring back a deleted task' })
  restore(@Context() ctx: Ctx, @Param('id', uuid) id: string) { return this.tasks.restore(ctx, id); }

  @Post(':id/steps') @ApiOperation({ summary: 'Add a step' })
  addStep(@Context() ctx: Ctx, @Param('id', uuid) id: string, @Body() dto: StepDto) { return this.details.addStep(ctx, id, dto.text); }

  @Patch(':id/steps/:stepId') @HttpCode(204) @ApiOperation({ summary: 'Tick or rename a step' })
  updateStep(@Context() ctx: Ctx, @Param('id', uuid) id: string, @Param('stepId', uuid) stepId: string, @Body() dto: UpdateStepDto) { return this.details.updateStep(ctx, id, stepId, dto); }

  @Delete(':id/steps/:stepId') @HttpCode(204) @ApiOperation({ summary: 'Delete a step' })
  removeStep(@Context() ctx: Ctx, @Param('id', uuid) id: string, @Param('stepId', uuid) stepId: string) { return this.details.removeStep(ctx, id, stepId); }

  @Post(':id/comments') @ApiOperation({ summary: 'Comment. "@Full Name" notifies that person.' })
  comment(@Context() ctx: Ctx, @Param('id', uuid) id: string, @Body() dto: CommentDto) { return this.details.comment(ctx, id, dto.body); }

  @Post(':id/comments/files') @UseInterceptors(FilesInterceptor('files', MAX_FILES, { limits: { fileSize: env.files.maxBytes, files: MAX_FILES } }))
  @ApiConsumes('multipart/form-data') @ApiBody({ schema: { type: 'object', properties: { body: { type: 'string' }, files: { type: 'array', items: { type: 'string', format: 'binary' } } } } })
  @ApiOperation({ summary: 'Comment with files attached (up to 10). The text may be empty when there are files.' })
  commentWithFiles(@Context() ctx: Ctx, @Param('id', uuid) id: string, @Body() dto: CommentFilesDto, @UploadedFiles() files: Express.Multer.File[] = []) { return this.details.comment(ctx, id, dto.body ?? '', files); }

  @Delete(':id/comments/:commentId') @HttpCode(204) @ApiOperation({ summary: 'Delete a comment' })
  removeComment(@Context() ctx: Ctx, @Param('id', uuid) id: string, @Param('commentId', uuid) commentId: string) { return this.details.removeComment(ctx, id, commentId); }
}
