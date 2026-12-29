import { Body, Controller, Get, HttpCode, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { NOTIFICATION_TYPES, type NotificationType } from '@trestle/shared';
import { Context, type Ctx } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { Flag, Ids, OneOf, Whole } from '../common/fields.js';
import { NotificationsService } from './notifications.service.js';

class ListQuery {
  @OneOf(['all', 'unread'], { optional: true }) show?: 'all' | 'unread';
  @Whole({ min: 1, max: 1000, optional: true }) page?: number;
}
class ReadBody {
  @Ids({ max: 200, optional: true, about: 'Leave out to mark everything as read' }) ids?: string[];
}
class PrefBody {
  @OneOf(NOTIFICATION_TYPES) type: NotificationType;
  @OneOf(['inApp', 'email']) channel: 'inApp' | 'email';
  @Flag() on: boolean;
}

@ApiTags('Notifications')
@Controller('workspaces/:ws/notifications')
@UseGuards(WorkspaceGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get() @ApiOperation({ summary: 'My notifications, newest first' })
  list(@Context() ctx: Ctx, @Query() q: ListQuery) { return this.notifications.list(ctx, q.show === 'unread', q.page ?? 1); }

  @Post('read') @HttpCode(204) @ApiOperation({ summary: 'Mark some or all as read' })
  read(@Context() ctx: Ctx, @Body() body: ReadBody) { return this.notifications.markRead(ctx, body.ids); }

  @Get('settings') @ApiOperation({ summary: 'What I am told about, and where' })
  prefs(@Context() ctx: Ctx) { return this.notifications.prefs(ctx); }

  @Patch('settings') @ApiOperation({ summary: 'Turn one notification on or off' })
  setPref(@Context() ctx: Ctx, @Body() b: PrefBody) { return this.notifications.setPref(ctx, b.type, b.channel, b.on); }
}
