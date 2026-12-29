import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, ORIGIN, base, company, start, stop } from './harness.js';

beforeAll(start);
afterAll(stop);

describe('login', () => {
  it('signs up, logs out and logs in again', async () => {
    const c = await new Client('Nora').signUp('first-password');
    expect((await c.get('/me')).body.user.name).toBe('Nora');
    await c.call('POST', '/api/auth/sign-out', {});
    c.cookie = '';
    expect((await c.get('/me')).status).toBe(401);
    expect((await c.call('POST', '/api/auth/sign-in/email', { email: c.email, password: 'wrong-password' })).status).toBe(401);
    expect((await c.call('POST', '/api/auth/sign-in/email', { email: c.email, password: 'first-password' })).status).toBe(200);
    expect((await c.get('/me')).status).toBe(200);
  });
  it('refuses short passwords and duplicate emails', async () => {
    const c = await new Client('Dup').signUp();
    expect((await c.call('POST', '/api/auth/sign-up/email', { name: 'X', email: 'short@example.com', password: '1234567' })).status).toBe(400);
    expect((await c.call('POST', '/api/auth/sign-up/email', { name: 'X', email: c.email, password: 'long-enough-1' })).status).toBeGreaterThanOrEqual(400);
  });
  it('changes the password and ends other sessions', async () => {
    const c = await new Client('Pat').signUp('old-password-1');
    const phone = new Client();
    await phone.call('POST', '/api/auth/sign-in/email', { email: c.email, password: 'old-password-1' });
    expect((await c.call('POST', '/api/auth/change-password', { currentPassword: 'nope-nope', newPassword: 'new-password-1' })).status).toBe(400);
    expect((await c.call('POST', '/api/auth/change-password', { currentPassword: 'old-password-1', newPassword: 'new-password-1', revokeOtherSessions: true })).status).toBe(200);
    expect((await phone.get('/me')).status).toBe(401);
    expect((await c.get('/me')).status).toBe(200);
  });
  it('sets an HttpOnly, SameSite cookie', async () => {
    const res = await fetch(`${base}/api/auth/sign-up/email`, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'C', email: `c${Date.now()}@example.com`, password: 'long-enough-1' }) });
    expect(res.headers.get('set-cookie')).toMatch(/HttpOnly/i);
    expect(res.headers.get('set-cookie')).toMatch(/SameSite=Lax/i);
  });
  it('needs a login everywhere except public routes', async () => {
    const nobody = new Client();
    for (const path of ['/me', '/workspaces/00000000-0000-7000-8000-000000000000']) expect((await nobody.get(path)).status).toBe(401);
    for (const path of ['/health', '/config']) expect((await nobody.get(path)).status).toBe(200);
  });
  it('refuses changes that come from another website', async () => {
    const c = await new Client('Csrf').signUp();
    const res = await c.call('POST', '/api/v1/workspaces', { name: 'Evil' }, { origin: 'https://evil.example' });
    expect(res.status).toBe(403);
  });
});

describe('demo', () => {
  it('opens as each role and cannot be damaged', async () => {
    for (const [role, sees] of [['FOUNDER', 5], ['ADMIN', 5], ['HR', 0], ['MANAGER', 5], ['TEAM_LEAD', 2], ['EMPLOYEE', 2]] as const) {
      const c = new Client();
      const { body } = await c.post('/demo/login', { role });
      const ws = `/workspaces/${body.workspaceId}`;
      expect((await c.get(ws)).body.role).toBe(role);
      expect((await c.get(`${ws}/projects`)).body).toHaveLength(sees);
      if (role !== 'ADMIN') continue;
      expect((await c.del(ws, { name: 'Northwind Studio' })).status).toBe(403);
      expect((await c.post(`${ws}/invitations`, { email: 'a@example.com', role: 'EMPLOYEE' })).status).toBe(403);
      expect((await c.call('POST', '/api/auth/change-password', { currentPassword: 'x', newPassword: 'long-enough-1' })).status).toBe(403);
    }
  });
});

describe('invitations', () => {
  it('works once, only for the invited email', async () => {
    const { admin, ws } = await company();
    const guest = await new Client('Gina').signUp();
    const thief = await new Client('Theo').signUp();
    const token = (await admin.post(`${ws}/invitations`, { email: guest.email.toUpperCase(), role: 'EMPLOYEE' })).body.url.split('/').pop();
    expect((await new Client().get(`/invitations/${token}`)).body).toMatchObject({ email: guest.email, role: 'EMPLOYEE', hasAccount: true });
    expect((await thief.post(`/invitations/${token}/accept`)).status).toBe(403);
    expect((await guest.post(`/invitations/${token}/accept`)).status).toBe(200);
    expect((await guest.post(`/invitations/${token}/accept`)).status).toBe(404);
    expect((await new Client().get('/invitations/made-up-token')).status).toBe(404);
  });
});
