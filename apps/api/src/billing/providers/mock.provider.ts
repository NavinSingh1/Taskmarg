import { env } from '../../config/env.js';
import type { BillingProvider, CheckoutRequest } from './provider.js';

/** Test payments. Opens a page in the app that is marked as a test and takes no card details. */
export class MockProvider implements BillingProvider {
  readonly name = 'mock' as const;
  async checkout({ plan, yearly }: CheckoutRequest) { return { url: `${env.webUrl}/app/checkout?plan=${plan}&yearly=${yearly}` }; }
  async cancel() {}
  async setSeats() {}
  parseWebhook() { return null; }
}
