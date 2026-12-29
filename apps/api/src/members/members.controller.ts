import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Context, type Ctx, Me, Needs, type Person, Public } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { InviteDto, UpdateMemberDto } from './members.dto.js';
import { MembersService } from './members.service.js';

@ApiTags('People')
@Controller('workspaces/:ws')
@UseGuards(WorkspaceGuard)
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get('members') @ApiOperation({ summary: 'Everyone in the workspace' })
  list(@Context() ctx: Ctx) { return this.members.list(ctx.workspaceId); }

  @Patch('members/:userId') @HttpCode(204) @ApiOperation({ summary: 'Change a role or job title' })
  update(@Context() ctx: Ctx, @Param('userId') userId: string, @Body() dto: UpdateMemberDto) { return this.members.update(ctx, userId, dto); }

  @Delete('members/:userId') @HttpCode(204) @Needs('members.manage') @ApiOperation({ summary: 'Remove someone from the workspace' })
  remove(@Context() ctx: Ctx, @Param('userId') userId: string) { return this.members.remove(ctx, userId); }

  @Get('invitations') @Needs('members.manage') @ApiOperation({ summary: 'Invitations that are still open' })
  invitations(@Context() ctx: Ctx) { return this.members.invitations(ctx); }

  @Post('invitations') @Needs('members.manage') @ApiOperation({ summary: 'Invite someone by email' })
  invite(@Context() ctx: Ctx, @Body() dto: InviteDto) { return this.members.invite(ctx, dto); }

  @Delete('invitations/:id') @HttpCode(204) @Needs('members.manage') @ApiOperation({ summary: 'Cancel an invitation' })
  cancel(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string) { return this.members.cancelInvitation(ctx, id); }
}

@ApiTags('People')
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly members: MembersService) {}

  @Public() @Get(':token') @ApiOperation({ summary: 'What an invitation link is for' })
  preview(@Param('token') token: string) { return this.members.preview(token); }

  @Post(':token/accept') @HttpCode(200) @ApiOperation({ summary: 'Join the workspace' })
  accept(@Me() me: Person, @Param('token') token: string) { return this.members.accept(me, token); }
}
