import { Module } from '@nestjs/common';
import { BillingController, WebhooksController } from './billing.controller.js';
import { BillingService } from './billing.service.js';

@Module({ controllers: [BillingController, WebhooksController], providers: [BillingService], exports: [BillingService] })
export class BillingModule {}
