import { Module } from '@nestjs/common';
import { NotificationsController } from '../notifications/notifications.controller.js';
import { InsightsController } from './insights.controller.js';
import { InsightsService } from './insights.service.js';

@Module({ controllers: [InsightsController, NotificationsController], providers: [InsightsService] })
export class InsightsModule {}
