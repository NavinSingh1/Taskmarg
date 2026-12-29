import { Body, Controller, Get, HttpCode, Param, Post, type RawBodyRequest, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Context, type Ctx, Needs, Public } from '../access/context.js';
import { WorkspaceGuard } from '../access/guards.js';
import { Flag, OneOf } from '../common/fields.js';
import { BillingService } from './billing.service.js';

class PlanDto {
  @OneOf(['PRO', 'BUSINESS']) plan: 'PRO' | 'BUSINESS';
  @Flag() yearly: boolean;
}

@ApiTags('Billing')
@Controller('workspaces/:ws/billing')
@UseGuards(WorkspaceGuard)
@Needs('billing.manage')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get() @ApiOperation({ summary: 'Plan, seats, storage and invoices (admin)' })
  overview(@Context() ctx: Ctx) { return this.billing.overview(ctx); }

  @Post('checkout') @HttpCode(200) @ApiOperation({ summary: 'Start a payment. Answers with the payment page address.' })
  checkout(@Context() ctx: Ctx, @Body() dto: PlanDto) { return this.billing.checkout(ctx, dto.plan, dto.yearly); }

  @Post('mock-confirm') @HttpCode(204) @ApiOperation({ summary: 'Test payments only: finish the test checkout' })
  confirm(@Context() ctx: Ctx, @Body() dto: PlanDto) { return this.billing.confirmMock(ctx, dto.plan, dto.yearly); }

  @Post('cancel') @HttpCode(204) @ApiOperation({ summary: 'Cancel the paid plan' })
  cancel(@Context() ctx: Ctx) { return this.billing.cancel(ctx); }
}

@ApiTags('Billing')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly billing: BillingService) {}

  @Public() @Post(':provider') @HttpCode(204) @ApiOperation({ summary: 'Payment events from Razorpay or Stripe, checked by signature' })
  receive(@Param('provider') provider: string, @Req() req: RawBodyRequest<Request>) { return this.billing.webhook(provider, req.rawBody, req.headers); }
}
