import { createHmac } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Company, company, start, stop } from './harness.js';

let app: NestExpressApplication;
let c: Company;
beforeAll(async () => { app = await start(); c = await company(); });
afterAll(stop);

describe('plans', () => {
  it('limits the Free plan and lifts the limits after paying', async () => {
    const owner = await new Client('Fay Free').signUp();
    const ws = `/workspaces/${(await owner.post('/workspaces', { name: 'Small' })).body.id}`;
    for (let i = 0; i < 3; i++) expect((await owner.post(`${ws}/projects`, { name: `P${i}` })).status).toBe(201);
    expect((await owner.post(`${ws}/projects`, { name: 'P4' })).body.error.code).toBe('plan_limit');
    expect((await owner.get(`${ws}/reports`)).body.error.code).toBe('plan_limit');
    for (let i = 0; i < 4; i++) expect((await owner.post(`${ws}/invitations`, { email: `f${i}${Date.now()}@example.com`, role: 'EMPLOYEE' })).status).toBe(201);
    expect((await owner.post(`${ws}/invitations`, { email: 'sixth@example.com', role: 'EMPLOYEE' })).body.error.code).toBe('plan_limit');

    expect((await owner.post(`${ws}/billing/checkout`, { plan: 'PRO', yearly: true })).body.url).toContain('/app/checkout?plan=PRO');
    await owner.post(`${ws}/billing/mock-confirm`, { plan: 'PRO', yearly: true });
    expect((await owner.post(`${ws}/projects`, { name: 'P4' })).status).toBe(201);
    expect((await owner.get(`${ws}/billing`)).body).toMatchObject({ plan: 'PRO', invoices: [{ amountCents: 640 * 12, status: 'Paid' }] });

    expect((await owner.post(`${ws}/billing/cancel`)).status).toBe(204);
    expect((await owner.get(ws)).body.plan).toBe('FREE');
    expect((await owner.get(`${ws}/projects`)).body).toHaveLength(4);
  });
});

describe('payment events', () => {
  const headers = (h: Record<string, string>) => h;
  it('accepts only genuine Razorpay events', async () => {
    const { RazorpayProvider } = await import('../dist/billing/providers/razorpay.provider.js');
    const raw = Buffer.from(JSON.stringify({ event: 'subscription.charged', created_at: 1, payload: { subscription: { entity: { id: 'sub_1', quantity: 4, current_end: 1893456000, notes: { workspaceId: 'w1', plan: 'PRO', yearly: 'false' } } }, payment: { entity: { id: 'pay_1', amount: 250000, currency: 'INR' } } } }));
    const signature = createHmac('sha256', 'rzp-secret').update(raw).digest('hex');
    const p = new RazorpayProvider();
    expect(p.parseWebhook(raw, headers({ 'x-razorpay-signature': signature, 'x-razorpay-event-id': 'evt_1' }))).toMatchObject({ id: 'evt_1', kind: 'active', workspaceId: 'w1', plan: 'PRO', seats: 4, invoice: { amountCents: 250000, currency: 'INR' } });
    expect(() => p.parseWebhook(Buffer.concat([raw, Buffer.from(' ')]), headers({ 'x-razorpay-signature': signature }))).toThrow();
    expect(() => p.parseWebhook(raw, {})).toThrow();
  });
  it('accepts only genuine, recent Stripe events', async () => {
    const { StripeProvider } = await import('../dist/billing/providers/stripe.provider.js');
    const raw = Buffer.from(JSON.stringify({ id: 'evt_2', type: 'customer.subscription.deleted', data: { object: { id: 'sub_2', status: 'canceled', metadata: { workspaceId: 'w2', plan: 'PRO', yearly: 'true' }, items: { data: [{ id: 'si', quantity: 2 }] } } } }));
    const sign = (t: number) => `t=${t},v1=${createHmac('sha256', 'whsec-test').update(`${t}.`).update(raw).digest('hex')}`;
    const now = Math.floor(Date.now() / 1000);
    const p = new StripeProvider();
    expect(p.parseWebhook(raw, headers({ 'stripe-signature': sign(now) }))).toMatchObject({ kind: 'ended', workspaceId: 'w2' });
    expect(() => p.parseWebhook(raw, headers({ 'stripe-signature': sign(now - 3600) }))).toThrow();
    expect(() => p.parseWebhook(raw, headers({ 'stripe-signature': `t=${now},v1=00` }))).toThrow();
  });
  it('refuses unknown providers at the webhook address', async () => expect((await new Client().post('/webhooks/stripe', { hello: 1 })).status).toBe(400));
});

describe('background work', () => {
  it('reminds people about tasks due today', async () => {
    const { ScheduleService } = await import('../dist/jobs/schedule.service.js');
    const today = new Date().toISOString().slice(0, 10);
    await c.admin.post(`${c.ws}/tasks`, { projectId: c.project.id, title: 'Due now', assigneeId: c.employee.id, due: today });
    await app.get(ScheduleService).morning(today);
    expect((await c.employee.get(`${c.ws}/notifications`)).body.items.map((n: { text: string }) => n.text)).toContain('Due now is due today');
  });
  it('writes the audit log', async () => {
    const actions = (await c.admin.get(`${c.ws}/audit`)).body.map((a: { action: string }) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['project.created', 'member.invited', 'billing.plan_changed']));
  });
  it('accepts only Slack addresses', async () => {
    for (const url of ['http://169.254.169.254/latest', 'https://hooks.slack.com.evil.example/services/x', 'https://evil.example/services/x']) expect((await c.admin.put(`${c.ws}/integrations/slack`, { url })).status).toBe(400);
    expect((await c.admin.put(`${c.ws}/integrations/slack`, { url: 'https://hooks.slack.com/services/T0/B0/abc' })).status).toBe(204);
    expect(JSON.stringify((await c.admin.get(`${c.ws}/integrations/slack`)).body)).not.toContain('hooks.slack.com');
  });
});

describe('workspace', () => {
  it('is deleted only with its exact name, and everything goes with it', async () => {
    const x = await company('Short lived');
    expect((await x.manager.del(x.ws, { name: 'Short lived' })).status).toBe(403);
    expect((await x.admin.del(x.ws, { name: 'wrong' })).status).toBe(409);
    expect((await x.admin.del(x.ws, { name: 'Short lived' })).status).toBe(204);
    expect((await x.admin.get(x.ws)).status).toBe(404);
  });
});

describe('connections', () => {
  it('stay open longer than the web server keeps them, so none is closed under a request', () => expect(app.getHttpServer().keepAliveTimeout).toBeGreaterThan(60_000));
});

describe('errors', () => {
  it('have one shape and give nothing away', async () => {
    const bad = await c.admin.call('POST', '/api/v1/workspaces', undefined, { 'content-type': 'application/json' });
    expect(bad.status).toBe(400);
    expect((await c.admin.get(`${c.ws}/tasks/not-a-uuid`)).status).toBe(400);
    const missing = await c.admin.get('/nowhere');
    expect(missing.body).toEqual({ error: { code: 'not_found', message: expect.any(String) } });
  });
});
