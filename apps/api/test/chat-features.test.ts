import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Client, type Company, company, start, stop } from './harness.js';

let c: Company;
let general: string;
beforeAll(async () => { await start(); c = await company(); general = `${c.ws}/channels/${(await channels(c.admin)).find((x) => x.type === 'GENERAL')!.id}`; });
afterAll(stop);

interface Row { id: string; type: string; name: string; unread: number; muted: boolean; memberIds: string[]; ownerId: string }
interface Msg { id: string; body: string; edited: boolean; pinned: boolean; taskId: string | null; replies: number; removed: boolean; replyTo: { id: string; text: string } | null; reactions: { emoji: string; userIds: string[] }[]; files: { id: string }[] }
const channels = async (who: Client) => (await who.get<Row[]>(`${c.ws}/channels`)).body;
const say = async (who: Client, body: string, more: object = {}, at = general) => (await who.post(`${at}/messages`, { body, ...more })).body.id as string;
const list = async (who: Client, query = '', at = general) => (await who.get<{ items: Msg[] }>(`${at}/messages${query}`)).body.items;
const one = async (id: string, who = c.admin, at = general) => (await who.get<Msg>(`${at}/messages/${id}`)).body;
const notices = async (who: Client) => (await who.get(`${c.ws}/notifications?show=all&page=1`)).body.items.map((n: { text: string }) => n.text) as string[];

describe('replies and threads', () => {
  it('quotes the message that was answered and tells its author', async () => {
    const first = await say(c.lead, 'Is the page ready?');
    const answer = await say(c.employee, 'Yes', { replyToId: first });
    expect((await one(answer)).replyTo).toMatchObject({ id: first, text: 'Is the page ready?' });
    expect(await notices(c.lead)).toContain('replied to you in General chat');
    await c.lead.del(`${general}/messages/${first}`);
    expect((await one(answer)).replyTo!.text).toBe('Message removed');
  });
  it('keeps thread messages out of the main conversation and counts them', async () => {
    const root = await say(c.lead, 'Release plan');
    const inside = await say(c.employee, 'I can test it', { threadId: root });
    expect((await list(c.admin)).map((m) => m.id)).not.toContain(inside);
    expect((await list(c.admin, `?thread=${root}`)).map((m) => m.id)).toEqual([inside]);
    expect((await one(root)).replies).toBe(1);
    expect((await c.lead.post(`${general}/messages`, { body: 'x', threadId: inside })).status).toBe(404);
  });
  it('does not accept a reply to a message from another conversation', async () => {
    const { id } = (await c.lead.post(`${c.ws}/channels/direct`, { userId: c.employee.id })).body;
    const secret = await say(c.lead, 'Private words', {}, `${c.ws}/channels/${id}`);
    expect((await c.admin.post(`${general}/messages`, { body: 'x', replyToId: secret })).status).toBe(404);
    expect((await c.admin.get(`${general}/messages/${secret}`)).status).toBe(404);
  });
});

describe('editing, reactions and pins', () => {
  it('lets only the author edit, and notifies only newly named people', async () => {
    const id = await say(c.employee, 'Hello @Leo Lead');
    const before = (await notices(c.lead)).length;
    expect((await c.admin.patch(`${general}/messages/${id}`, { body: 'Changed' })).status).toBe(403);
    expect((await c.employee.patch(`${general}/messages/${id}`, { body: 'Hello @Leo Lead and @Mia Manager' })).status).toBe(204);
    expect(await one(id)).toMatchObject({ body: 'Hello @Leo Lead and @Mia Manager', edited: true });
    expect((await notices(c.lead)).length).toBe(before);
    expect(await notices(c.manager)).toContain('mentioned you in General chat');
    expect((await c.employee.patch(`${general}/messages/${id}`, { body: '  ' })).status).toBe(400);
  });
  it('adds a reaction and takes it back', async () => {
    const id = await say(c.lead, 'We shipped');
    await c.employee.post(`${general}/messages/${id}/reactions`, { emoji: '🎉' });
    await c.admin.post(`${general}/messages/${id}/reactions`, { emoji: '🎉' });
    expect((await one(id)).reactions).toEqual([{ emoji: '🎉', userIds: [c.employee.id, c.admin.id] }]);
    await c.employee.post(`${general}/messages/${id}/reactions`, { emoji: '🎉' });
    expect((await one(id)).reactions).toEqual([{ emoji: '🎉', userIds: [c.admin.id] }]);
    expect((await c.employee.post(`${general}/messages/${id}/reactions`, { emoji: '<b>' })).status).toBe(400);
  });
  it('pins, lists and unpins, and forgets the pin of a removed message', async () => {
    const [a, b] = [await say(c.lead, 'Office Wi-Fi'), await say(c.lead, 'Holidays')];
    for (const id of [a, b]) expect((await c.employee.put(`${general}/messages/${id}/pin`, { pinned: true })).status).toBe(204);
    expect((await c.admin.get<Msg[]>(`${general}/pins`)).body.map((m) => m.id)).toEqual([b, a]);
    await c.employee.put(`${general}/messages/${a}/pin`, { pinned: false });
    await c.lead.del(`${general}/messages/${b}`);
    expect((await c.admin.get(`${general}/pins`)).body).toEqual([]);
    const news = (await channels(c.employee)).find((x) => x.type === 'ANNOUNCEMENTS')!.id;
    const n = await say(c.manager, 'News', {}, `${c.ws}/channels/${news}`);
    expect((await c.employee.put(`${c.ws}/channels/${news}/messages/${n}/pin`, { pinned: true })).status).toBe(403);
  });
});

describe('groups', () => {
  it('are private to their members, admins included', async () => {
    const { id } = (await c.lead.post(`${c.ws}/channels/group`, { name: 'Launch crew', userIds: [c.employee.id] })).body;
    const at = `${c.ws}/channels/${id}`;
    await say(c.lead, 'Only for the crew', {}, at);
    expect((await channels(c.employee)).find((x) => x.id === id)).toMatchObject({ type: 'GROUP', name: 'Launch crew', unread: 1, ownerId: c.lead.id });
    expect((await channels(c.admin)).some((x) => x.id === id)).toBe(false);
    for (const path of ['/messages', '/pins', '/reads']) expect((await c.admin.get(at + path)).status).toBe(404);
    expect((await c.admin.patch(`${at}/group`, { add: [c.admin.id] })).status).toBe(404);
    expect((await c.admin.get(`${c.ws}/search?q=crew`)).body.messages).toEqual([]);
    expect((await c.employee.get(`${c.ws}/search?q=crew`)).body.messages[0]).toMatchObject({ channelId: id, text: 'Only for the crew' });
  });
  it('can be renamed and grown by members, cut down by the owner, and left', async () => {
    const { id } = (await c.lead.post(`${c.ws}/channels/group`, { name: 'Design', userIds: [c.employee.id] })).body;
    const at = `${c.ws}/channels/${id}`;
    expect((await c.employee.patch(`${at}/group`, { name: 'Design team', add: [c.manager.id] })).status).toBe(204);
    expect((await c.employee.patch(`${at}/group`, { remove: [c.manager.id] })).status).toBe(403);
    expect((await c.lead.patch(`${at}/group`, { remove: [c.manager.id] })).status).toBe(204);
    expect((await c.manager.get(`${at}/messages`)).status).toBe(404);
    await c.lead.post(`${at}/leave`);
    expect((await channels(c.employee)).find((x) => x.id === id)).toMatchObject({ name: 'Design team', ownerId: c.employee.id, memberIds: [c.employee.id] });
    await c.employee.post(`${at}/leave`);
    expect((await c.employee.get(`${at}/messages`)).status).toBe(404);
  });
  it('refuses people from other companies, and drops people who leave the company', async () => {
    const stranger = await company('Elsewhere');
    expect((await c.lead.post(`${c.ws}/channels/group`, { name: 'x', userIds: [stranger.admin.id] })).status).toBe(404);
    const temp = await c.join('Tom Temp', 'EMPLOYEE');
    const { id } = (await c.lead.post(`${c.ws}/channels/group`, { name: 'Temps', userIds: [temp.id] })).body;
    await c.admin.del(`${c.ws}/members/${temp.id}`);
    expect((await channels(c.lead)).find((x) => x.id === id)!.memberIds).toEqual([c.lead.id]);
  });
  it('does not turn other channels into groups', async () => {
    expect((await c.admin.patch(`${general}/group`, { name: 'x' })).status).toBe(403);
    expect((await c.admin.post(`${general}/leave`)).status).toBe(403);
  });
});

describe('the rest', () => {
  it('links a task made from a message, for people who manage that task', async () => {
    const id = await say(c.employee, 'Fix the footer');
    expect((await c.employee.put(`${general}/messages/${id}/task`, { taskId: c.mine.id })).status).toBe(403);
    expect((await c.lead.put(`${general}/messages/${id}/task`, { taskId: c.mine.id })).status).toBe(204);
    expect((await one(id)).taskId).toBe(c.mine.id);
  });
  it('searches only what the person can read, and never removed messages', async () => {
    const id = await say(c.lead, 'The zebra budget is approved');
    expect((await c.employee.get(`${c.ws}/search?q=ZEBRA`)).body.messages[0]).toMatchObject({ id, author: { id: c.lead.id } });
    await c.lead.del(`${general}/messages/${id}`);
    expect((await c.employee.get(`${c.ws}/search?q=zebra`)).body.messages).toEqual([]);
  });
  it('shows who has seen the conversation', async () => {
    await c.employee.post(`${general}/read`);
    const reads = (await c.lead.get<{ userId: string }[]>(`${general}/reads`)).body.map((r) => r.userId);
    expect(reads).toContain(c.employee.id);
    expect(reads).not.toContain(c.lead.id);
  });
  it('mutes for one person without marking anything as read', async () => {
    const fresh = await c.join('Nia New', 'EMPLOYEE');
    const before = (await channels(fresh)).find((x) => x.type === 'GENERAL')!;
    expect((await fresh.put(`${general}/mute`, { muted: true })).status).toBe(204);
    expect((await channels(fresh)).find((x) => x.type === 'GENERAL')).toMatchObject({ muted: true, unread: before.unread });
    expect((await channels(c.employee)).find((x) => x.type === 'GENERAL')!.muted).toBe(false);
    expect((await c.lead.get<{ userId: string }[]>(`${general}/reads`)).body.map((r) => r.userId)).not.toContain(fresh.id);
  });
  it('plays voice messages in the page but still downloads web pages', async () => {
    const send = async (type: string, name: string) => { const f = new FormData(); f.append('files', new Blob(['data'], { type }), name); return one((await c.lead.post(`${general}/messages/files`, f)).body.id); };
    const kind = async (m: Msg) => (await c.admin.get(`${general}/files/${m.files[0]!.id}?inline=1`)).headers.get('content-type');
    expect(await kind(await send('audio/webm', 'voice.webm'))).toBe('audio/webm');
    expect(await kind(await send('text/html', 'page.html'))).toBe('application/octet-stream');
  });
  it('posts a different video link each time', async () => {
    const ids = [(await c.lead.post(`${general}/meeting`)).body.id, (await c.lead.post(`${general}/meeting`)).body.id];
    const [a, b] = [(await one(ids[0])).body, (await one(ids[1])).body];
    expect(a).toMatch(/https:\/\/\S+\/Taskmarg-[0-9a-f-]{36}$/);
    expect(a).not.toBe(b);
  });
  it('says that summaries are off without a key, and keeps them behind the conversation’s own checks', async () => {
    expect((await c.lead.get('/config')).body.aiSummary).toBe(false);
    expect((await c.lead.post(`${general}/summary`, {})).body.error.code).toBe('summary_off');
    const { id } = (await c.lead.post(`${c.ws}/channels/direct`, { userId: c.employee.id })).body;
    expect((await c.admin.post(`${c.ws}/channels/${id}/summary`, {})).status).toBe(404);
  });
});
