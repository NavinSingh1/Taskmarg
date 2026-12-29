import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, StreamableFile, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Context, type Ctx } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { env } from '../config/env.js';
import { MAX_FILES, delivery } from '../files/uploads.js';
import { DirectDto, EditMessageDto, GroupDto, LinkTaskDto, MessageDto, MessageFilesDto, MessagesQuery, MuteDto, PinDto, ReactionDto, SummaryDto, UpdateGroupDto } from './chat.dto.js';
import { ChatService } from './chat.service.js';
import { SummaryService } from './summary.service.js';

@ApiTags('Chat')
@Controller('workspaces/:ws/channels')
@UseGuards(WorkspaceGuard)
export class ChatController {
  constructor(private readonly chat: ChatService, private readonly summaries: SummaryService) {}

  @Get() @ApiOperation({ summary: 'Conversations I can read, with unread counts' })
  list(@Context() ctx: Ctx) { return this.chat.list(ctx); }

  @Post('direct') @HttpCode(200) @ApiOperation({ summary: 'Open a direct conversation with someone' })
  direct(@Context() ctx: Ctx, @Body() dto: DirectDto) { return this.chat.direct(ctx, dto.userId); }

  @Post('group') @ApiOperation({ summary: 'Start a group conversation' })
  group(@Context() ctx: Ctx, @Body() dto: GroupDto) { return this.chat.createGroup(ctx, dto.name, dto.userIds); }

  @Patch(':id/group') @HttpCode(204) @ApiOperation({ summary: 'Rename a group, add people or take them out' })
  updateGroup(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateGroupDto) { return this.chat.updateGroup(ctx, id, dto); }

  @Post(':id/leave') @HttpCode(204) @ApiOperation({ summary: 'Leave a group. The last person to leave deletes it.' })
  leave(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string) { return this.chat.leaveGroup(ctx, id); }

  @Get(':id/messages') @ApiOperation({ summary: 'Messages of a conversation or one thread, 50 at a time, oldest first' })
  messages(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Query() q: MessagesQuery) { return this.chat.messages(ctx, id, q.before, q.thread); }

  @Post(':id/messages') @ApiOperation({ summary: 'Send a message' })
  post(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MessageDto) { return this.chat.post(ctx, id, dto); }

  @Post(':id/messages/files') @UseInterceptors(FilesInterceptor('files', MAX_FILES, { limits: { fileSize: env.files.maxBytes, files: MAX_FILES } }))
  @ApiConsumes('multipart/form-data') @ApiBody({ schema: { type: 'object', properties: { body: { type: 'string' }, replyToId: { type: 'string' }, threadId: { type: 'string' }, files: { type: 'array', items: { type: 'string', format: 'binary' } } } } })
  @ApiOperation({ summary: 'Send a message with files (up to 10). The text may be empty when there are files.' })
  postFiles(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MessageFilesDto, @UploadedFiles() files: Express.Multer.File[] = []) { return this.chat.post(ctx, id, { ...dto, body: dto.body ?? '' }, files); }

  @Get(':id/files/:fileId') @ApiOperation({ summary: 'Download a file sent in a conversation. With ?inline=1, PNG, JPEG, GIF and WebP pictures and voice messages are shown instead.' })
  async file(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Param('fileId', ParseUUIDPipe) fileId: string, @Query('inline') inline?: string) {
    const { file, stream } = await this.chat.file(ctx, id, fileId);
    return new StreamableFile(stream, { ...delivery(file, inline === '1'), length: file.size });
  }

  @Get(':id/messages/:messageId') @ApiOperation({ summary: 'One message' })
  message(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Param('messageId', ParseUUIDPipe) messageId: string) { return this.chat.message(ctx, id, messageId); }

  @Patch(':id/messages/:messageId') @HttpCode(204) @ApiOperation({ summary: 'Edit my message' })
  edit(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Param('messageId', ParseUUIDPipe) messageId: string, @Body() dto: EditMessageDto) { return this.chat.edit(ctx, id, messageId, dto.body); }

  @Post(':id/messages/:messageId/reactions') @HttpCode(204) @ApiOperation({ summary: 'Add my reaction, or take it back' })
  react(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Param('messageId', ParseUUIDPipe) messageId: string, @Body() dto: ReactionDto) { return this.chat.react(ctx, id, messageId, dto.emoji); }

  @Put(':id/messages/:messageId/pin') @HttpCode(204) @ApiOperation({ summary: 'Pin or unpin a message' })
  pin(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Param('messageId', ParseUUIDPipe) messageId: string, @Body() dto: PinDto) { return this.chat.pin(ctx, id, messageId, dto.pinned); }

  @Put(':id/messages/:messageId/task') @HttpCode(204) @ApiOperation({ summary: 'Link the task that was made from a message' })
  linkTask(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Param('messageId', ParseUUIDPipe) messageId: string, @Body() dto: LinkTaskDto) { return this.chat.linkTask(ctx, id, messageId, dto.taskId); }

  @Get(':id/pins') @ApiOperation({ summary: 'Pinned messages, newest pin first' })
  pins(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string) { return this.chat.pins(ctx, id); }

  @Post(':id/meeting') @ApiOperation({ summary: 'Post a link to a new video room' })
  meeting(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string) { return this.chat.meeting(ctx, id); }

  @Post(':id/summary') @HttpCode(200) @Throttle({ default: { limit: 6, ttl: 60_000 } }) @ApiOperation({ summary: 'Summarize what was said since a moment (needs ANTHROPIC_API_KEY)' })
  summary(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SummaryDto) { return this.summaries.summarize(ctx, id, dto.since); }

  @Get(':id/reads') @ApiOperation({ summary: 'When the other people last read this conversation' })
  reads(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string) { return this.chat.reads(ctx, id); }

  @Put(':id/mute') @HttpCode(204) @ApiOperation({ summary: 'Mute or unmute a conversation for me' })
  mute(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MuteDto) { return this.chat.mute(ctx, id, dto.muted); }

  @Delete(':id/messages/:messageId') @HttpCode(204) @ApiOperation({ summary: 'Remove my message (admins: any message outside direct chats)' })
  remove(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Param('messageId', ParseUUIDPipe) messageId: string) { return this.chat.removeMessage(ctx, id, messageId); }

  @Post(':id/read') @HttpCode(204) @ApiOperation({ summary: 'Mark a conversation as read' })
  read(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string) { return this.chat.read(ctx, id); }
}
