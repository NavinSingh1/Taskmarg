import { type Socket, io } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Client, type Company, ORIGIN, base, company, start, stop } from './harness.js';

let c: Company;
const sockets: Socket[] = [];
beforeAll(async () => { await start(); c = await company(); });
afterAll(async () => { sockets.forEach((s) => s.disconnect()); await stop(); });

const connect = (who: Client, workspaceId = c.id, origin = ORIGIN) => {
  const s = io(base, { transports: ['websocket'], extraHeaders: { cookie: who.cookie, origin }, auth: { workspaceId }, reconnection: false, forceNew: true });
  sockets.push(s);
  return s;
};
const next = <T>(s: Socket, event: string, match: (v: T) => boolean = () => true, ms = 3000) => new Promise<T | null>((done) => {
  const timer = setTimeout(() => { s.off(event, on); done(null); }, ms);
  const on = (v: T) => { if (!match(v)) return; clearTimeout(timer); s.off(event, on); done(v); };
  s.on(event, on);
});
const channel = async (who: Client, type: string) => (await who.get(`${c.ws}/channels`)).body.find((x: { type: string }) => x.type === type);

describe('chat', () => {
  it('delivers messages live, with unread counts', async () => {
    const eve = connect(c.employee);
    await next(eve, 'presence');
    const general = await channel(c.admin, 'GENERAL');
    const arrival = next<{ type: string }>(eve, 'live', (e) => e.type === 'message');
    await c.admin.post(`${c.ws}/channels/${general.id}/messages`, { body: 'Hello all' });
    expect(await arrival).toEqual({ type: 'message', channelId: general.id });
    expect((await channel(c.employee, 'GENERAL')).unread).toBe(1);
    await c.employee.post(`${c.ws}/channels/${general.id}/read`);
    expect((await channel(c.employee, 'GENERAL')).unread).toBe(0);
  });
  it('shows who is typing to the other people only', async () => {
    const [eve, leo] = [connect(c.employee), connect(c.lead)];
    await Promise.all([next(eve, 'presence'), next(leo, 'presence')]);
    const general = await channel(c.admin, 'GENERAL');
    const seen = next(leo, 'typing');
    const echo = next(eve, 'typing', undefined, 500);
    eve.emit('typing', general.id);
    expect(await seen).toEqual({ channelId: general.id, name: 'Eve Employee' });
    expect(await echo).toBeNull();
  });
  it('keeps announcements for managers and admins', async () => {
    const a = await channel(c.employee, 'ANNOUNCEMENTS');
    expect(a.canPost).toBe(false);
    expect((await c.employee.post(`${c.ws}/channels/${a.id}/messages`, { body: 'x' })).status).toBe(403);
    expect((await c.manager.post(`${c.ws}/channels/${a.id}/messages`, { body: 'News' })).status).toBe(201);
  });
  it('keeps direct messages private, even from admins', async () => {
    const { id } = (await c.lead.post(`${c.ws}/channels/direct`, { userId: c.employee.id })).body;
    expect((await c.employee.post(`${c.ws}/channels/direct`, { userId: c.lead.id })).body.id).toBe(id);
    const admin = connect(c.admin);
    await next(admin, 'presence');
    const leak = next(admin, 'live', (e: { type: string }) => e.type === 'message', 700);
    await c.lead.post(`${c.ws}/channels/${id}/messages`, { body: 'Just us' });
    expect(await leak).toBeNull();
    expect((await c.admin.get(`${c.ws}/channels/${id}/messages`)).status).toBe(404);
    expect((await c.employee.get(`${c.ws}/channels/${id}/messages`)).body.items[0].body).toBe('Just us');
  });
  it('hides channels of projects someone cannot see', async () => {
    const all = (await c.admin.get(`${c.ws}/channels`)).body;
    const hidden = all.find((x: { projectId: string }) => x.projectId === c.hidden.id);
    expect((await c.employee.get(`${c.ws}/channels`)).body.map((x: { id: string }) => x.id)).not.toContain(hidden.id);
    expect((await c.employee.get(`${c.ws}/channels/${hidden.id}/messages`)).status).toBe(404);
  });
  it('lets authors and admins remove messages and really erases the text', async () => {
    const g = `${c.ws}/channels/${(await channel(c.admin, 'GENERAL')).id}/messages`;
    const { id } = (await c.employee.post(g, { body: 'Oops secret' })).body;
    expect((await c.manager.del(`${g}/${id}`)).status).toBe(403);
    expect((await c.admin.del(`${g}/${id}`)).status).toBe(204);
    expect(JSON.stringify((await c.admin.get(g)).body)).not.toContain('Oops secret');
  });
  it('pages through long conversations', async () => {
    const { id } = (await c.manager.post(`${c.ws}/channels/direct`, { userId: c.admin.id })).body;
    const path = `${c.ws}/channels/${id}/messages`;
    for (let i = 0; i < 55; i++) await c.manager.post(path, { body: `m${i}` });
    const latest = (await c.admin.get(path)).body;
    expect([latest.items.length, latest.more, latest.items.at(-1).body]).toEqual([50, true, 'm54']);
    const older = (await c.admin.get(`${path}?before=${latest.items[0].id}`)).body;
    expect(older.items.map((m: { body: string }) => m.body)).toEqual(['m0', 'm1', 'm2', 'm3', 'm4']);
  });
  it('refuses live connections without a login, from another company or another website', async () => {
    const stranger = await company('Elsewhere');
    const refused = (s: Socket) => new Promise((r) => { s.on('disconnect', () => r('closed')); s.on('connect_error', () => r('closed')); setTimeout(() => r('open'), 2500); });
    const nobody = { cookie: '' } as Client;
    expect(await Promise.all([refused(connect(nobody)), refused(connect(stranger.admin)), refused(connect(c.admin, c.id, 'https://evil.example'))])).toEqual(['closed', 'closed', 'closed']);
  });
});

describe('files', () => {
  const upload = (who: Client, name: string, content: string | Uint8Array<ArrayBuffer>, task = c.mine.id) => { const f = new FormData(); f.set('file', new Blob([content], { type: 'text/html' }), name); return who.post(`${c.ws}/tasks/${task}/files`, f); };
  it('uploads, lists, downloads and deletes', async () => {
    const { status, body } = await upload(c.employee, 'नोट्स plan.html', '<script>alert(1)</script>');
    expect([status, body.fileName]).toEqual([201, 'नोट्स plan.html']);
    expect((await c.lead.get(`${c.ws}/projects/${c.project.id}/files`)).body[0].id).toBe(body.id);
    const got = await c.lead.get<string>(`${c.ws}/files/${body.id}`);
    expect(got.body).toBe('<script>alert(1)</script>');
    expect(got.headers.get('content-disposition')).toMatch(/^attachment/);
    expect(got.headers.get('content-type')).toBe('application/octet-stream');
    expect((await c.employee.del(`${c.ws}/files/${body.id}`)).status).toBe(204);
    expect((await c.lead.get(`${c.ws}/files/${body.id}`)).status).toBe(404);
  });
  it('refuses programs, empty and oversized files', async () => {
    expect((await upload(c.admin, 'virus.exe', 'x')).status).toBe(400);
    expect((await upload(c.admin, 'empty.txt', '')).status).toBe(400);
    expect((await upload(c.admin, 'big.bin', new Uint8Array(1024 * 1024 + 10))).status).toBe(413);
  });
  it('keeps files of hidden projects hidden', async () => {
    const { body } = await upload(c.admin, 'plan.txt', 'secret', c.secret.id);
    expect((await c.employee.get(`${c.ws}/files/${body.id}`)).status).toBe(404);
    expect((await upload(c.employee, 'x.txt', 'x', c.secret.id)).status).toBe(404);
  });
});
