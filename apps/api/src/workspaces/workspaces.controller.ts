import { Body, Controller, Delete, Get, HttpCode, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PEOPLE_COLORS } from '@trestle/shared';
import { Context, type Ctx, Me, Needs, type Person } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { conflict, forbidden } from '../common/errors.js';
import { Text } from '../common/fields.js';
import { PrismaService } from '../common/prisma.service.js';
import { HistoryService } from '../insights/history.service.js';
import { MembersService } from '../members/members.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';

class NameDto { @Text({ min: 1, max: 60 }) name: string; }
/** Organization details. Only the name is needed. */
class OrgDetailsDto {
  @Text({ max: 80, optional: true }) industry?: string;
  @Text({ max: 20, optional: true }) teamSize?: string;
  @Text({ max: 80, optional: true }) country?: string;
  @Text({ max: 200, optional: true }) website?: string;
  @Text({ max: 40, optional: true }) phone?: string;
  @Text({ max: 300, optional: true }) address?: string;
}
class CreateOrgDto extends OrgDetailsDto { @Text({ min: 1, max: 60 }) name: string; }
class UpdateOrgDto extends OrgDetailsDto { @Text({ min: 1, max: 60, optional: true }) name?: string; }
const DETAILS = { industry: true, teamSize: true, country: true, website: true, phone: true, address: true } as const;

@ApiTags('Workspace')
@Controller()
export class WorkspacesController {
  constructor(private readonly db: PrismaService, private readonly members: MembersService, private readonly history: HistoryService, private readonly live: RealtimeService) {}

  @Get('me') @ApiOperation({ summary: 'Who I am and which workspaces I belong to' })
  async me(@Me() me: Person) {
    const rows = await this.db.membership.findMany({ where: { userId: me.id }, include: { workspace: true }, orderBy: { createdAt: 'asc' } });
    return { user: me, workspaces: rows.map((m) => ({ id: m.workspaceId, name: m.workspace.name, role: m.role, isDemo: m.workspace.isDemo })) };
  }

  @Post('workspaces') @ApiOperation({ summary: 'Set up an organization with its details. I become its founder.' })
  async create(@Me() me: Person, @Body() dto: CreateOrgDto) {
    if ((await this.db.membership.count({ where: { userId: me.id, role: { in: ['ADMIN', 'FOUNDER'] } } })) >= 10) throw conflict('too_many', 'You can run up to 10 organizations.');
    const w = await this.db.workspace.create({ data: { ...dto, memberships: { create: { userId: me.id, role: 'FOUNDER', jobTitle: 'Founder', color: PEOPLE_COLORS[0] } }, channels: { create: [{ type: 'ANNOUNCEMENTS' }, { type: 'GENERAL' }] } } });
    return { id: w.id, name: w.name };
  }

  @Get('workspaces/:ws') @UseGuards(WorkspaceGuard) @ApiOperation({ summary: 'Workspace, my role and everyone in it' })
  async open(@Context() ctx: Ctx) {
    const [organization, people] = await Promise.all([this.db.workspace.findUniqueOrThrow({ where: { id: ctx.workspaceId }, select: DETAILS }), this.members.list(ctx.workspaceId)]);
    return { id: ctx.workspaceId, name: ctx.workspaceName, plan: ctx.plan, isDemo: ctx.isDemo, role: ctx.role, me: ctx.user, organization, people };
  }

  @Patch('workspaces/:ws') @HttpCode(204) @UseGuards(WorkspaceGuard) @Needs('workspace.manage') @ApiOperation({ summary: 'Change the organization name or details (admin)' })
  async update(@Context() ctx: Ctx, @Body() dto: UpdateOrgDto) {
    if (ctx.isDemo) throw forbidden('The shared demo cannot be changed.');
    await this.db.workspace.update({ where: { id: ctx.workspaceId }, data: dto });
    if (dto.name && dto.name !== ctx.workspaceName) await this.history.audit(ctx, 'workspace.renamed', dto.name);
    else await this.history.audit(ctx, 'workspace.details_changed', 'Organization details');
    this.live.toWorkspace(ctx.workspaceId, { type: 'workspace' });
  }

  @Delete('workspaces/:ws') @HttpCode(204) @UseGuards(WorkspaceGuard) @Needs('workspace.manage') @ApiOperation({ summary: 'Delete the workspace and everything in it (admin)' })
  async remove(@Context() ctx: Ctx, @Body() { name }: NameDto) {
    if (ctx.isDemo) throw forbidden('The shared demo cannot be deleted.');
    if (name !== ctx.workspaceName) throw conflict('name_mismatch', 'Type the workspace name exactly to delete it.');
    this.live.toWorkspace(ctx.workspaceId, { type: 'removed' });
    await this.db.$transaction([
      ...(['notification', 'activity', 'savedFilter', 'invoice', 'auditLog'] as const).map((t) => (this.db[t] as typeof this.db.notification).deleteMany({ where: { workspaceId: ctx.workspaceId } })),
      this.db.workspace.delete({ where: { id: ctx.workspaceId } }),
    ]);
  }
}
