import { Body, Controller, Delete, Get, HttpCode, Post, Put, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { planHas } from '@trestle/shared';
import { Context, type Ctx, Needs } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { conflict, forbidden, invalid } from '../common/errors.js';
import { Text } from '../common/fields.js';
import { PrismaService } from '../common/prisma.service.js';
import { HistoryService } from '../insights/history.service.js';
import { SlackService } from './slack.service.js';

class SlackDto { @Text({ min: 1, max: 300, about: 'Incoming webhook address from Slack' }) url: string; }

@ApiTags('Connected apps')
@Controller('workspaces/:ws/integrations/slack')
@UseGuards(WorkspaceGuard)
@Needs('integrations.manage')
export class SlackController {
  constructor(private readonly db: PrismaService, private readonly slack: SlackService, private readonly history: HistoryService) {}

  @Get() @ApiOperation({ summary: 'Is Slack connected?' })
  async status(@Context() ctx: Ctx) { return { connected: !!(await this.db.workspace.findUniqueOrThrow({ where: { id: ctx.workspaceId } })).slackWebhookUrl }; }

  @Put() @HttpCode(204) @ApiOperation({ summary: 'Connect Slack with an incoming webhook' })
  async connect(@Context() ctx: Ctx, @Body() { url }: SlackDto) {
    if (ctx.isDemo) throw forbidden('This is the shared demo. Create your own workspace to connect Slack.');
    if (!planHas(ctx.plan, 'slack')) throw conflict('plan_limit', 'Slack updates are part of the Pro plan.');
    if (!SlackService.isWebhook(url)) throw invalid('Paste an address that starts with https://hooks.slack.com/services/', 'url');
    await this.db.workspace.update({ where: { id: ctx.workspaceId }, data: { slackWebhookUrl: url } });
    await this.history.audit(ctx, 'slack.connected');
  }

  @Post('test') @HttpCode(204) @ApiOperation({ summary: 'Send a test message' })
  async test(@Context() ctx: Ctx) {
    if (!(await this.slack.post(ctx.workspaceId, `Taskmarg is connected to ${ctx.workspaceName}.`).catch(() => false))) throw invalid('Slack did not accept the message. Check the webhook address.');
  }

  @Delete() @HttpCode(204) @ApiOperation({ summary: 'Disconnect Slack' })
  async disconnect(@Context() ctx: Ctx) {
    await this.db.workspace.update({ where: { id: ctx.workspaceId }, data: { slackWebhookUrl: null } });
    await this.history.audit(ctx, 'slack.disconnected');
  }
}
