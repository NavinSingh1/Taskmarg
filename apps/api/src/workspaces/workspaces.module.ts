import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module.js';
import { InvitationsController, MembersController } from '../members/members.controller.js';
import { MembersService } from '../members/members.service.js';
import { WorkspacesController } from './workspaces.controller.js';

@Module({ imports: [BillingModule], controllers: [WorkspacesController, MembersController, InvitationsController], providers: [MembersService] })
export class WorkspacesModule {}
