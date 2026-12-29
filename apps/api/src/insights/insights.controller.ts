import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Context, type Ctx, Needs } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { InsightsService } from './insights.service.js';

@ApiTags('Home and reports')
@Controller('workspaces/:ws')
@UseGuards(WorkspaceGuard)
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get('overview') @ApiOperation({ summary: 'All tasks I can see, in short form' })
  overview(@Context() ctx: Ctx) { return this.insights.overview(ctx); }

  @Get('activity') @ApiOperation({ summary: 'Latest activity in my projects' })
  activity(@Context() ctx: Ctx) { return this.insights.activity(ctx); }

  @Get('reports') @Needs('reports') @ApiOperation({ summary: 'Finished work against plan (team lead and up, Pro plan)' })
  reports(@Context() ctx: Ctx) { return this.insights.reports(ctx); }

  @Get('workload') @Needs('workload') @ApiOperation({ summary: 'Open tasks per person and day (team lead and up, Pro plan)' })
  workload(@Context() ctx: Ctx) { return this.insights.workload(ctx); }

  @Get('export.csv') @Needs('reports') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="tasks.csv"') @ApiOperation({ summary: 'All tasks I can see as a CSV file' })
  csv(@Context() ctx: Ctx) { return this.insights.csv(ctx); }

  @Get('audit') @Needs('audit.read') @ApiOperation({ summary: 'Audit log (admin, Business plan)' })
  audit(@Context() ctx: Ctx) { return this.insights.audit(ctx); }
}
