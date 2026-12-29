import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../access/context.js';
import { PrismaService } from '../common/prisma.service.js';
import { env } from '../config/env.js';
import { MailService } from '../mail/mail.service.js';

@ApiTags('System')
@Public()
@SkipThrottle()
@Controller()
export class HealthController {
  constructor(private readonly db: PrismaService, private readonly mail: MailService) {}

  @Get('health') @ApiOperation({ summary: 'Is the API up and connected to the database?' })
  async health() {
    try {
      await this.db.$queryRaw`SELECT 1`;
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException('The database cannot be reached.');
    }
  }

  @Get('config') @ApiOperation({ summary: 'Which optional features are turned on' })
  config() {
    return { demo: env.demoMode, googleLogin: !!(env.google.clientId && env.google.clientSecret), billingProvider: env.billingProvider, mailIsMock: this.mail.isMock, maxUploadMb: env.files.maxBytes / 1024 / 1024, aiSummary: !!env.anthropicKey };
  }
}
