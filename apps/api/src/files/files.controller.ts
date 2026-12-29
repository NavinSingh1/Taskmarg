import { Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Context, type Ctx } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { env } from '../config/env.js';
import { FilesService } from './files.service.js';
import { delivery } from './uploads.js';

@ApiTags('Files')
@Controller('workspaces/:ws')
@UseGuards(WorkspaceGuard)
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Get('projects/:id/files') @ApiOperation({ summary: 'Files attached to tasks in a project' })
  list(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string) { return this.files.listForProject(ctx, id); }

  @Post('tasks/:id/files') @UseInterceptors(FileInterceptor('file', { limits: { fileSize: env.files.maxBytes, files: 1 } }))
  @ApiConsumes('multipart/form-data') @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } }) @ApiOperation({ summary: 'Attach a file to a task' })
  upload(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file?: Express.Multer.File) { return this.files.upload(ctx, id, file); }

  @Get('files/:id') @ApiOperation({ summary: 'Download a file. With ?inline=1, PNG, JPEG, GIF and WebP pictures are shown instead.' })
  async download(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string, @Query('inline') inline?: string) {
    const { file, stream } = await this.files.open(ctx, id);
    // Anything but a plain picture is always a download, never shown inside the site, so an uploaded page cannot run there.
    return new StreamableFile(stream, { ...delivery(file, inline === '1'), length: file.size });
  }

  @Delete('files/:id') @HttpCode(204) @ApiOperation({ summary: 'Delete a file (who added it, or who manages the project)' })
  remove(@Context() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string) { return this.files.remove(ctx, id); }
}
