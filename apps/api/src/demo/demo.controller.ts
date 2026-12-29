import { Body, Controller, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES, type Role } from '@trestle/shared';
import type { Response } from 'express';
import { Public } from '../access/context.js';
import { forbidden } from '../common/errors.js';
import { OneOf } from '../common/fields.js';
import { env } from '../config/env.js';
import { DemoService } from './demo.service.js';

class DemoDto { @OneOf(ROLES) role: Role; }

@ApiTags('Demo')
@Controller('demo')
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Public() @Post('login') @ApiOperation({ summary: 'Open the shared demo as one of the six roles (DEMO_MODE only)' })
  async login(@Body() { role }: DemoDto, @Res({ passthrough: true }) res: Response) {
    if (!env.demoMode) throw forbidden('The demo is turned off.');
    const { cookies, workspaceId } = await this.demo.login(role);
    res.setHeader('Set-Cookie', cookies);
    return { workspaceId };
  }
}
