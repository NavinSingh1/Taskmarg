import { randomUUID } from 'node:crypto';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { type Plan, priceCents } from '@trestle/shared';
import type { Ctx } from '../access/context.js';
import { conflict, forbidden, invalid } from '../common/errors.js';
import { PrismaService } from '../common/prisma.service.js';
import { env } from '../config/env.js';
import { HistoryService } from '../insights/history.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { MockProvider } from './providers/mock.provider.js';
import { BadSignature, type BillingEvent, type BillingProvider } from './providers/provider.js';
import { RazorpayProvider } from './providers/razorpay.provider.js';
import { StripeProvider } from './providers/stripe.provider.js';

type PaidPlan = Exclude<Plan, 'FREE'>;
const PROVIDERS = { mock: MockProvider, razorpay: RazorpayProvider, stripe: StripeProvider };

@Injectable()
export class BillingService {
  private readonly log = new Logger('Billing');
  readonly provider: BillingProvider = new PROVIDERS[env.billingProvider]();

  constructor(private readonly db: PrismaService, private readonly history: HistoryService, private readonly live: RealtimeService) {}

  async overview(ctx: Ctx) {
    const [subscription, invoices, seats, storage] = await Promise.all([
      this.db.subscription.findUnique({ where: { workspaceId: ctx.workspaceId }, select: { plan: true, yearly: true, seats: true, status: true, currentPeriodEnd: true } }),
      this.db.invoice.findMany({ where: { workspaceId: ctx.workspaceId }, orderBy: { issuedAt: 'desc' }, take: 24, select: { id: true, amountCents: true, currency: true, status: true, issuedAt: true } }),
      this.db.membership.count({ where: { workspaceId: ctx.workspaceId } }),
      this.db.attachment.aggregate({ where: { workspaceId: ctx.workspaceId }, _sum: { size: true } }),
    ]);
    return { plan: ctx.plan, provider: this.provider.name, subscription, invoices, seats, storageBytes: storage._sum.size ?? 0 };
  }

  async checkout(ctx: Ctx, plan: PaidPlan, yearly: boolean) {
    if (ctx.isDemo) throw forbidden('This is the shared demo. Create your own workspace to choose a plan.');
    const current = await this.db.subscription.findUnique({ where: { workspaceId: ctx.workspaceId } });
    if (current && current.status !== 'ended' && this.provider.name !== 'mock') throw conflict('already_subscribed', 'Cancel the current plan before choosing another one.');
    const seats = await this.db.membership.count({ where: { workspaceId: ctx.workspaceId } });
    return this.call(() => this.provider.checkout({ workspaceId: ctx.workspaceId, email: ctx.user.email, plan, yearly, seats }));
  }

  /** Only with BILLING_PROVIDER=mock: stands in for the provider saying "paid". */
  async confirmMock(ctx: Ctx, plan: PaidPlan, yearly: boolean) {
    if (this.provider.name !== 'mock') throw forbidden('Test payments are turned off.');
    if (ctx.isDemo) throw forbidden('This is the shared demo. Create your own workspace to choose a plan.');
    const seats = await this.db.membership.count({ where: { workspaceId: ctx.workspaceId } });
    const months = yearly ? 12 : 1;
    const periodEnd = new Date();
    periodEnd.setUTCMonth(periodEnd.getUTCMonth() + months);
    await this.apply({ id: `mock_${randomUUID()}`, kind: 'active', workspaceId: ctx.workspaceId, subscriptionId: `mock_${ctx.workspaceId}`, plan, yearly, seats, periodEnd, invoice: { id: `test_${randomUUID()}`, amountCents: priceCents(plan, yearly) * seats * months, currency: 'USD' } });
    await this.history.audit(ctx, 'billing.plan_changed', `${plan}${yearly ? ', yearly' : ''}`);
  }

  async cancel(ctx: Ctx) {
    const subscription = await this.db.subscription.findUnique({ where: { workspaceId: ctx.workspaceId } });
    if (ctx.isDemo) throw forbidden('This is the shared demo.');
    if (!subscription?.providerSubscriptionId || subscription.status === 'ended') throw invalid('There is no paid plan to cancel.');
    await this.call(() => this.provider.cancel(subscription.providerSubscriptionId!));
    // Real providers keep the plan until the paid period ends and then send an event. The mock ends at once.
    if (this.provider.name === 'mock') await this.apply({ id: `mock_${randomUUID()}`, kind: 'ended', workspaceId: ctx.workspaceId, subscriptionId: subscription.providerSubscriptionId });
    else await this.db.subscription.update({ where: { workspaceId: ctx.workspaceId }, data: { status: 'cancelling' } });
    await this.history.audit(ctx, 'billing.cancelled');
  }

  async webhook(provider: string, rawBody: Buffer | undefined, headers: Record<string, string | string[] | undefined>) {
    if (provider !== this.provider.name || !rawBody) throw invalid('Unknown payment provider.');
    let event: BillingEvent | null;
    try {
      event = this.provider.parseWebhook(rawBody, headers);
    } catch (e) {
      if (e instanceof BadSignature) throw invalid('The signature does not match.');
      throw e;
    }
    if (event) await this.apply(event);
  }

  /** Keeps the number of paid seats equal to the number of people. */
  async syncSeats(workspaceId: string) {
    const subscription = await this.db.subscription.findUnique({ where: { workspaceId } });
    if (!subscription?.providerSubscriptionId || subscription.status !== 'active') return;
    const seats = await this.db.membership.count({ where: { workspaceId } });
    if (seats === subscription.seats) return;
    try {
      await this.provider.setSeats(subscription.providerSubscriptionId, seats);
      await this.db.subscription.update({ where: { workspaceId }, data: { seats } });
    } catch (e) {
      this.log.error(`Could not update seats for ${workspaceId}: ${(e as Error).message}`);
    }
  }

  private async apply(event: BillingEvent) {
    const done = await this.db.$transaction(async (tx) => {
      const { count } = await tx.webhookEvent.createMany({ data: { id: event.id, provider: this.provider.name }, skipDuplicates: true });
      const workspace = await tx.workspace.findUnique({ where: { id: event.workspaceId } });
      if (!count || !workspace) return false;
      if (event.kind === 'ended') {
        await tx.subscription.updateMany({ where: { workspaceId: event.workspaceId, providerSubscriptionId: event.subscriptionId }, data: { status: 'ended' } });
        await tx.workspace.update({ where: { id: event.workspaceId }, data: { plan: 'FREE' } });
        return true;
      }
      const data = { provider: this.provider.name, providerSubscriptionId: event.subscriptionId, status: event.kind, ...(event.plan ? { plan: event.plan } : {}), ...(event.yearly !== undefined ? { yearly: event.yearly } : {}), ...(event.seats ? { seats: event.seats } : {}), ...(event.periodEnd ? { currentPeriodEnd: event.periodEnd } : {}) };
      await tx.subscription.upsert({ where: { workspaceId: event.workspaceId }, create: { workspaceId: event.workspaceId, seats: 1, plan: 'PRO', ...data }, update: data });
      if (event.plan) await tx.workspace.update({ where: { id: event.workspaceId }, data: { plan: event.plan } });
      if (event.invoice) await tx.invoice.createMany({ data: { id: event.invoice.id, workspaceId: event.workspaceId, amountCents: event.invoice.amountCents, currency: event.invoice.currency, status: 'Paid' }, skipDuplicates: true });
      return true;
    });
    if (done) this.live.toWorkspace(event.workspaceId, { type: 'workspace' });
  }

  private async call<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (e) {
      this.log.error((e as Error).message);
      throw new ServiceUnavailableException('The payment service could not be reached. Try again in a minute.');
    }
  }
}
