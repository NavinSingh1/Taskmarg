import { createHmac, timingSafeEqual } from 'node:crypto';
import { BadSignature, type BillingEvent, type BillingProvider, type CheckoutRequest, planVariable, required } from './provider.js';

interface Subscription { id: string; quantity: number; current_end: number | null; notes: Record<string, string> }
interface Payload { event: string; created_at: number; payload: { subscription?: { entity: Subscription }; payment?: { entity: { id: string; amount: number; currency: string } } } }

const KINDS: Record<string, BillingEvent['kind']> = { 'subscription.activated': 'active', 'subscription.charged': 'active', 'subscription.updated': 'active', 'subscription.pending': 'past_due', 'subscription.halted': 'ended', 'subscription.cancelled': 'ended', 'subscription.completed': 'ended' };

/** Razorpay Subscriptions: https://razorpay.com/docs/api/payments/subscriptions */
export class RazorpayProvider implements BillingProvider {
  readonly name = 'razorpay' as const;

  private async call<T>(method: string, path: string, body?: object): Promise<T> {
    const res = await fetch(`https://api.razorpay.com/v1${path}`, {
      method, headers: { 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from(`${required('RAZORPAY_KEY_ID')}:${required('RAZORPAY_KEY_SECRET')}`).toString('base64')}` },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Razorpay answered ${res.status} to ${method} ${path}`);
    return res.json() as Promise<T>;
  }

  async checkout({ workspaceId, plan, yearly, seats }: CheckoutRequest) {
    const { short_url } = await this.call<{ short_url: string }>('POST', '/subscriptions', { plan_id: required(planVariable('RAZORPAY_PLAN', plan, yearly)), quantity: seats, total_count: yearly ? 10 : 120, customer_notify: 1, notes: { workspaceId, plan, yearly: String(yearly) } });
    return { url: short_url };
  }
  async cancel(id: string) { await this.call('POST', `/subscriptions/${id}/cancel`, { cancel_at_cycle_end: 1 }); }
  async setSeats(id: string, seats: number) { await this.call('PATCH', `/subscriptions/${id}`, { quantity: seats, schedule_change_at: 'now' }); }

  parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): BillingEvent | null {
    const expected = createHmac('sha256', required('RAZORPAY_WEBHOOK_SECRET')).update(rawBody).digest();
    const given = Buffer.from(String(headers['x-razorpay-signature'] ?? ''), 'hex');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new BadSignature();
    const { event, created_at, payload } = JSON.parse(rawBody.toString('utf8')) as Payload;
    const kind = KINDS[event];
    const subscription = payload.subscription?.entity;
    if (!kind || !subscription?.notes?.workspaceId) return null;
    const payment = payload.payment?.entity;
    return {
      id: String(headers['x-razorpay-event-id'] ?? `${event}:${subscription.id}:${created_at}`), kind, workspaceId: subscription.notes.workspaceId, subscriptionId: subscription.id, seats: subscription.quantity,
      plan: subscription.notes.plan as BillingEvent['plan'], yearly: subscription.notes.yearly === 'true',
      ...(subscription.current_end ? { periodEnd: new Date(subscription.current_end * 1000) } : {}),
      ...(event === 'subscription.charged' && payment ? { invoice: { id: payment.id, amountCents: payment.amount, currency: payment.currency } } : {}),
    };
  }
}
