import { Module } from '@nestjs/common';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { SummaryService } from './summary.service.js';

@Module({ controllers: [ChatController], providers: [ChatService, SummaryService, RealtimeGateway], exports: [ChatService] })
export class ChatModule {}
