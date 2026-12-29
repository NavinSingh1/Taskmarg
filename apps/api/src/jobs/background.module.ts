import { Module } from '@nestjs/common';
import { DemoController } from '../demo/demo.controller.js';
import { DemoService } from '../demo/demo.service.js';
import { SlackController } from '../integrations/slack.controller.js';
import { SlackService } from '../integrations/slack.service.js';
import { ScheduleService } from './schedule.service.js';

/** Scheduled work, and the features it drives: Slack updates and the nightly demo reset. */
@Module({ controllers: [SlackController, DemoController], providers: [SlackService, DemoService, ScheduleService] })
export class BackgroundModule {}
