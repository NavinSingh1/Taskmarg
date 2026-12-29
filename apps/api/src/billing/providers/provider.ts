import type { Plan } from '@trestle/shared';

export interface CheckoutRequest { workspaceId: string; email: string; plan: Exclude<Plan, 'FREE'>; yearly: boolean; seats: number }

/** A provider's webhook, turned into the few facts the app needs. */
export interface BillingEvent {
  id: string;
  kind: 'active' | 'past_due' | 'ended';
  workspaceId: string;
  subscriptionId: string;
  plan?: Exclude<Plan, 'FREE'>;
  yearly?: boolean;
  seats?: number;
  periodEnd?: Date;
  invoice?: { id: string; amountCents: number; currency: string };
}

export interface BillingProvider {
  readonly name: 'mock' | 'razorpay' | 'stripe';
  /** Returns the address of the provider's own payment page. Card details never reach this app. */
  checkout(request: CheckoutRequest): Promise<{ url: string }>;
  cancel(subscriptionId: string): Promise<void>;
  setSeats(subscriptionId: string, seats: number): Promise<void>;
  /** Checks the signature. Returns null for events that do not matter, and throws when the signature is wrong. */
  parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): BillingEvent | null;
}

export class BadSignature extends Error {}

/** Environment name of the provider's plan or price id, for example STRIPE_PRICE_PRO_YEARLY. */
export const planVariable = (prefix: string, plan: string, yearly: boolean) => `${prefix}_${plan}_${yearly ? 'YEARLY' : 'MONTHLY'}`;
export const required = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set.`);
  return value;
};
