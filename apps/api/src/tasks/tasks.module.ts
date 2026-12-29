import { Module } from '@nestjs/common';
import { FiltersController } from '../filters/filters.controller.js';
import { ChatModule } from '../chat/chat.module.js';
import { SearchController } from '../search/search.controller.js';
import { TaskDetailsService } from './task-details.service.js';
import { TasksController } from './tasks.controller.js';
import { TasksService } from './tasks.service.js';

@Module({ imports: [ChatModule], controllers: [TasksController, SearchController, FiltersController], providers: [TasksService, TaskDetailsService] })
export class TasksModule {}
