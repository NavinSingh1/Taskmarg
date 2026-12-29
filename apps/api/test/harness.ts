import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Role } from '@trestle/shared';

export const ORIGIN = 'http://localhost:3999';
export let base = '';
let app: NestExpressApplication;

export async function start() {
  const { createApp } = await import('../dist/create-app.js');
  ({ app } = await createApp());
  await app.listen(0);
  base = (await app.getUrl()).replace('[::1]', 'localhost');
  return app;
}
export const stop = () => app.close();

export interface Reply<T = any> { status: number; body: T; headers: Headers }

/** A person with their own cookie jar. */
export class Client {
  cookie = '';
  id = '';
  email = '';
  constructor(public name = 'Someone') {}

  async call<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply<T>> {
    const form = body instanceof FormData;
    const res = await fetch(base + path, { method, redirect: 'manual', headers: { origin: ORIGIN, ...(this.cookie ? { cookie: this.cookie } : {}), ...(body && !form ? { 'content-type': 'application/json' } : {}), ...headers }, ...(body ? { body: form ? body : JSON.stringify(body) } : {}) });
    const set = res.headers.getSetCookie();
    if (set.length) this.cookie = set.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    let parsed: unknown = text;
    try { parsed = JSON.parse(text); } catch { /* files and empty answers are not JSON */ }
    return { status: res.status, body: parsed as T, headers: res.headers };
  }
  get = <T = any>(path: string) => this.call<T>('GET', `/api/v1${path}`);
  post = <T = any>(path: string, body?: unknown) => this.call<T>('POST', `/api/v1${path}`, body);
  patch = <T = any>(path: string, body?: unknown) => this.call<T>('PATCH', `/api/v1${path}`, body);
  put = <T = any>(path: string, body?: unknown) => this.call<T>('PUT', `/api/v1${path}`, body);
  del = <T = any>(path: string, body?: unknown) => this.call<T>('DELETE', `/api/v1${path}`, body);

  async signUp(password = 'correct-horse-1') {
    this.email = `${this.name.toLowerCase().replace(/\W/g, '')}-${randomUUID().slice(0, 8)}@example.com`;
    const res = await this.call('POST', '/api/auth/sign-up/email', { name: this.name, email: this.email, password });
    if (res.status !== 200) throw new Error(`Sign-up failed: ${JSON.stringify(res.body)}`);
    this.id = res.body.user.id;
    return this;
  }
}

/** A company with one person in each role, on the Business plan so no limit gets in the way. */
export async function company(name = 'Test company') {
  const founder = await new Client('Fay Founder').signUp();
  const ws = `/workspaces/${(await founder.post('/workspaces', { name })).body.id}`;
  await founder.post(`${ws}/billing/mock-confirm`, { plan: 'BUSINESS', yearly: false });
  const join = async (person: string, role: Role) => {
    const client = await new Client(person).signUp();
    const { body } = await founder.post(`${ws}/invitations`, { email: client.email, role });
    const accepted = await client.post(`/invitations/${body.url.split('/').pop()}/accept`);
    if (accepted.status !== 200) throw new Error(`Joining failed: ${JSON.stringify(accepted.body)}`);
    return client;
  };
  const admin = await join('Ada Admin', 'ADMIN');
  const hr = await join('Hana People', 'HR');
  const manager = await join('Mia Manager', 'MANAGER');
  const lead = await join('Leo Lead', 'TEAM_LEAD');
  const employee = await join('Eve Employee', 'EMPLOYEE');
  const project = (await admin.post(`${ws}/projects`, { name: 'Alpha' })).body;
  const hidden = (await admin.post(`${ws}/projects`, { name: 'Hidden', isPrivate: true })).body;
  await admin.patch(`${ws}/projects/${project.id}`, { leadId: lead.id });
  const mine = (await admin.post(`${ws}/tasks`, { projectId: project.id, title: 'Task for Eve', assigneeId: employee.id })).body;
  const other = (await admin.post(`${ws}/tasks`, { projectId: project.id, title: 'Task for Leo', assigneeId: lead.id })).body;
  const secret = (await admin.post(`${ws}/tasks`, { projectId: hidden.id, title: 'Secret task' })).body;
  return { ws, id: ws.split('/')[2]!, founder, admin, hr, manager, lead, employee, project, hidden, mine, other, secret, join };
}
export type Company = Awaited<ReturnType<typeof company>>;
