import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env.js';
import { BadSignature, type BillingEvent, type BillingProvider, type CheckoutRequest, planVariable, required } from './provider.js';

interface Subscription { id: string; status: string; metadata: Record<string, string>; items: { data: { id: string; quantity: number; current_period_end?: number }[] } }
interface Invoice { id: string; amount_paid: number; currency: string; parent?: { subscription_details?: { subscription: string; metadata?: Record<string, string> } } }
interface Payload { id: string; type: string; data: { object: Subscription | Invoice } }

const TOLERANCE_SECONDS = 300;

/** Stripe Billing: https://docs.stripe.com/api/checkout/sessions */
export class StripeProvider implements BillingProvider {
  readonly name = 'stripe' as const;

  private async call<T>(method: string, path: string, form?: Record<string, string>): Promise<T> {
    const res = await fetch(`https://api.stripe.com/v1${path}`, { method, headers: { Authorization: `Bearer ${required('STRIPE_SECRET_KEY')}` }, ...(form ? { body: new URLSearchParams(form) } : {}), signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`Stripe answered ${res.status} to ${method} ${path}`);
    return res.json() as Promise<T>;
  }

  async checkout({ workspaceId, email, plan, yearly, seats }: CheckoutRequest) {
    const meta = { workspaceId, plan, yearly: String(yearly) };
    const { url } = await this.call<{ url: string }>('POST', '/checkout/sessions', {
      mode: 'subscription', customer_email: email, 'line_items[0][price]': required(planVariable('STRIPE_PRICE', plan, yearly)), 'line_items[0][quantity]': String(seats),
      success_url: `${env.webUrl}/app/settings/billing?paid=1`, cancel_url: `${env.webUrl}/app/settings/billing`,
      ...Object.fromEntries(Object.entries(meta).map(([k, v]) => [`subscription_data[metadata][${k}]`, v])),
    });
    return { url };
  }
  async cancel(id: string) { await this.call('POST', `/subscriptions/${id}`, { cancel_at_period_end: 'true' }); }
  async setSeats(id: string, seats: number) {
    const subscription = await this.call<Subscription>('GET', `/subscriptions/${id}`);
    await this.call('POST', `/subscriptions/${id}`, { 'items[0][id]': subscription.items.data[0]!.id, 'items[0][quantity]': String(seats) });
  }

  parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): BillingEvent | null {
    const parts = String(headers['stripe-signature'] ?? '').split(',').map((p) => p.split('=') as [string, string]);
    const time = Number(parts.find(([k]) => k === 't')?.[1]);
    if (!time || Math.abs(Date.now() / 1000 - time) > TOLERANCE_SECONDS) throw new BadSignature();
    const expected = createHmac('sha256', required('STRIPE_WEBHOOK_SECRET')).update(`${time}.`).update(rawBody).digest();
    const valid = parts.some(([k, v]) => { const given = Buffer.from(v ?? '', 'hex'); return k === 'v1' && given.length === expected.length && timingSafeEqual(given, expected); });
    if (!valid) throw new BadSignature();

    const { id, type, data } = JSON.parse(rawBody.toString('utf8')) as Payload;
    if (type === 'invoice.paid') {
      const invoice = data.object as Invoice;
      const details = invoice.parent?.subscription_details;
      if (!details?.metadata?.workspaceId) return null;
      return { id, kind: 'active', workspaceId: details.metadata.workspaceId, subscriptionId: details.subscription, plan: details.metadata.plan as BillingEvent['plan'], yearly: details.metadata.yearly === 'true', invoice: { id: invoice.id, amountCents: invoice.amount_paid, currency: invoice.currency.toUpperCase() } };
    }
    if (!type.startsWith('customer.subscription.')) return null;
    const s = data.object as Subscription;
    if (!s.metadata?.workspaceId) return null;
    const kind = type.endsWith('.deleted') || ['canceled', 'unpaid', 'incomplete_expired'].includes(s.status) ? 'ended' : ['active', 'trialing'].includes(s.status) ? 'active' : s.status === 'past_due' ? 'past_due' : null;
    if (!kind) return null;
    const item = s.items.data[0];
    return { id, kind, workspaceId: s.metadata.workspaceId, subscriptionId: s.id, plan: s.metadata.plan as BillingEvent['plan'], yearly: s.metadata.yearly === 'true', ...(item ? { seats: item.quantity } : {}), ...(item?.current_period_end ? { periodEnd: new Date(item.current_period_end * 1000) } : {}) };
  }
}
