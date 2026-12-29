import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Context, type Ctx, Needs } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { AttendanceQuery, ClockOutDto, CorrectDto } from './attendance.dto.js';
import { AttendanceService } from './attendance.service.js';

@ApiTags('Attendance')
@Controller('workspaces/:ws/attendance')
@UseGuards(WorkspaceGuard)
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get() @ApiOperation({ summary: 'Clock-in and clock-out times with EOD reports, newest first (own; team leads their people; HR, manager, admin, founder everyone)' })
  list(@Context() ctx: Ctx, @Query() query: AttendanceQuery) { return this.attendance.list(ctx, query); }

  @Get('me') @ApiOperation({ summary: 'Am I clocked in?' })
  mine(@Context() ctx: Ctx) { return this.attendance.mine(ctx); }

  @Post('clock-in') @ApiOperation({ summary: 'Start my working day' })
  clockIn(@Context() ctx: Ctx) { return this.attendance.clockIn(ctx); }

  @Post('clock-out') @HttpCode(200) @ApiOperation({ summary: 'Send my EOD report and end my working day' })
  clockOut(@Context() ctx: Ctx, @Body() { report }: ClockOutDto) { return this.attendance.clockOut(ctx, report); }

  @Patch(':id') @Needs('attendance.manage') @ApiOperation({ summary: 'Correct anyone\'s clock-in or clock-out time (HR, admin, founder)' })
  correct(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CorrectDto) { return this.attendance.correct(ctx, id, dto); }
}
