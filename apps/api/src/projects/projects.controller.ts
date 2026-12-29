import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Context, type Ctx, Needs } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { AddMemberDto, CreateProjectDto, ImportDto, MemberProjectsDto, UpdateProjectDto } from './projects.dto.js';
import { ProjectsService } from './projects.service.js';

@ApiTags('Projects')
@Controller('workspaces/:ws/projects')
@UseGuards(WorkspaceGuard)
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get() @ApiOperation({ summary: 'Projects I can see' })
  list(@Context() ctx: Ctx) { return this.projects.list(ctx); }

  @Post() @Needs('projects.create') @ApiOperation({ summary: 'Create a project (manager, admin)' })
  create(@Context() ctx: Ctx, @Body() dto: CreateProjectDto) { return this.projects.create(ctx, dto); }

  @Patch(':id') @ApiOperation({ summary: 'Change a project (its lead, manager, admin)' })
  update(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProjectDto) { return this.projects.update(ctx, id, dto); }

  @Delete(':id') @HttpCode(204) @Needs('projects.delete') @ApiOperation({ summary: 'Delete a project with its tasks, files and chat (manager, admin)' })
  remove(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string) { return this.projects.remove(ctx, id); }

  @Post(':id/members') @HttpCode(204) @ApiOperation({ summary: 'Give someone access to the project' })
  addMember(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddMemberDto) { return this.projects.addMember(ctx, id, dto.userId); }

  @Delete(':id/members/:userId') @HttpCode(204) @ApiOperation({ summary: 'Remove someone from the project' })
  removeMember(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Param('userId') userId: string) { return this.projects.removeMember(ctx, id, userId); }

  @Patch('members/:userId') @HttpCode(204) @ApiOperation({ summary: 'Add someone to and remove them from several projects at once (project lead, manager, admin)' })
  changeMember(@Context() ctx: Ctx, @Param('userId') userId: string, @Body() dto: MemberProjectsDto) { return this.projects.changeMember(ctx, userId, dto); }

  @Post(':id/import') @ApiOperation({ summary: 'Add up to 500 tasks from a spreadsheet' })
  import(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ImportDto) { return this.projects.importTasks(ctx, id, dto); }
}
