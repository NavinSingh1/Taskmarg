import { Global, Module } from '@nestjs/common';
import { AccessService } from './access/access.service.js';
import { PrismaService } from './common/prisma.service.js';
import { StorageService } from './files/storage.service.js';
import { HistoryService } from './insights/history.service.js';
import { JobsService } from './jobs/jobs.service.js';
import { MailService } from './mail/mail.service.js';
import { NotificationsService } from './notifications/notifications.service.js';
import { RealtimeService } from './realtime/realtime.service.js';

const shared = [PrismaService, AccessService, MailService, JobsService, RealtimeService, NotificationsService, HistoryService, StorageService];

/** Services that every feature uses. */
@Global()
@Module({ providers: shared, exports: shared })
export class CoreModule {}
