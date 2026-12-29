import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Company, company, start, stop } from './harness.js';

let c: Company;
let tasks: string;
beforeAll(async () => { await start(); c = await company(); tasks = `${c.ws}/tasks`; });
afterAll(stop);
const add = async (title: string, extra: object = {}) => (await c.admin.post(tasks, { projectId: c.project.id, title, ...extra })).body;

describe('tasks', () => {
  it('checks every field', async () => {
    const bad = async (body: object) => (await c.admin.post(tasks, { projectId: c.project.id, title: 'x', ...body })).status;
    expect(await bad({ title: '   ' })).toBe(400);
    expect(await bad({ title: 'x'.repeat(201) })).toBe(400);
    expect(await bad({ priority: 9 })).toBe(400);
    expect(await bad({ status: 'MAYBE' })).toBe(400);
    expect(await bad({ due: '2026-02-31' })).toBe(400);
    expect(await bad({ start: '2030-01-02', due: '2030-01-01' })).toBe(400);
    expect(await bad({ workspaceId: 'mine' })).toBe(400);
    const { body } = await c.admin.post(tasks, { projectId: c.project.id });
    expect(body.error.fields.title).toBeTruthy();
  });
  it('numbers tasks without gaps or repeats when many arrive at once', async () => {
    const made = await Promise.all(Array.from({ length: 12 }, (_, i) => add(`Parallel ${i}`)));
    expect(new Set(made.map((t) => t.code)).size).toBe(12);
  });
  it('spots two people changing the same task', async () => {
    const t = await add('Shared');
    expect((await c.admin.patch(`${tasks}/${t.id}`, { title: 'First', version: t.version })).status).toBe(200);
    const late = await c.manager.patch(`${tasks}/${t.id}`, { title: 'Second', version: t.version });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('version');
  });
  it('places cards between others and keeps the order', async () => {
    const [a, b, d] = [await add('A', { status: 'IN_REVIEW' }), await add('B', { status: 'IN_REVIEW' }), await add('D')];
    await c.admin.post(`${tasks}/${d.id}/move`, { status: 'IN_REVIEW', beforeId: b.id });
    const order = async () => (await c.admin.get(`${tasks}?projectId=${c.project.id}&status=IN_REVIEW`)).body.items.map((t: { title: string }) => t.title).filter((t: string) => 'ABD'.includes(t)).join('');
    expect(await order()).toBe('ADB');
    for (let i = 0; i < 60; i++) await c.admin.post(`${tasks}/${i % 2 ? a.id : d.id}/move`, { status: 'IN_REVIEW', beforeId: i % 2 ? d.id : a.id });
    expect(await order()).toBe('ADB');
  });
  it('records and clears the finish date', async () => {
    const t = await add('Finish me');
    expect((await c.admin.patch(`${tasks}/${t.id}`, { status: 'DONE' })).body.completedOn).toMatch(/^\d{4}/);
    expect((await c.admin.patch(`${tasks}/${t.id}`, { status: 'TODO' })).body.completedOn).toBeNull();
  });
  it('moves the other date along when one passes it', async () => {
    const t = await add('Dates', { start: '2030-01-01', due: '2030-01-05' });
    expect((await c.admin.patch(`${tasks}/${t.id}`, { start: '2030-01-10' })).body).toMatchObject({ start: '2030-01-10', due: '2030-01-10' });
  });
  it('refuses tasks that wait for each other', async () => {
    const a = await add('One');
    const b = await add('Two', { dependsOnId: a.id });
    expect((await c.admin.patch(`${tasks}/${a.id}`, { dependsOnId: b.id })).status).toBe(400);
    expect((await c.admin.patch(`${tasks}/${a.id}`, { dependsOnId: a.id })).status).toBe(400);
  });
  it('filters, sorts and pages', async () => {
    await add('Zebra unique', { priority: 3, label: 'Design' });
    const q = async (s: string) => (await c.admin.get(`${tasks}?projectId=${c.project.id}&${s}`)).body;
    expect((await q('q=zebra')).items).toHaveLength(1);
    expect((await q('priority=3&label=Design')).total).toBe(1);
    const page1 = await q('sort=title&dir=asc&pageSize=5&page=1');
    const page2 = await q('sort=title&dir=asc&pageSize=5&page=2');
    expect(page1.items).toHaveLength(5);
    expect(page1.items.at(-1).title.localeCompare(page2.items[0].title)).toBeLessThanOrEqual(0);
    expect((await c.admin.get(`${tasks}?q=${c.mine.code}`)).body.items[0].id).toBe(c.mine.id);
    expect((await c.admin.get(`${tasks}?sort=password`)).status).toBe(400);
  });
  it('deletes and restores', async () => {
    const t = await add('Gone');
    expect((await c.admin.del(`${tasks}/${t.id}`)).status).toBe(204);
    expect((await c.admin.get(`${tasks}/${t.id}`)).status).toBe(404);
    expect((await c.employee.post(`${tasks}/${t.id}/restore`)).status).toBe(403);
    expect((await c.admin.post(`${tasks}/${t.id}/restore`)).status).toBe(204);
    expect((await c.admin.get(`${tasks}/${t.id}`)).status).toBe(200);
  });
});

describe('comments and notifications', () => {
  it('tells the assignee and the people mentioned, not the writer', async () => {
    await c.lead.post(`${tasks}/${c.mine.id}/comments`, { body: 'Can @Mia Manager check this?' });
    const texts = async (who: typeof c.lead) => (await who.get(`${c.ws}/notifications`)).body.items.map((n: { text: string }) => n.text).join('|');
    expect(await texts(c.manager)).toContain('mentioned you in Task for Eve');
    expect(await texts(c.employee)).toContain('commented on Task for Eve');
    expect(await texts(c.lead)).not.toContain('commented on Task for Eve');
  });
  it('does not tell people about tasks they cannot open', async () => {
    await c.admin.post(`${tasks}/${c.secret.id}/comments`, { body: 'Hello @Eve Employee' });
    expect(JSON.stringify((await c.employee.get(`${c.ws}/notifications`)).body)).not.toContain('Secret task');
  });
  it('follows personal settings and marks as read', async () => {
    await c.employee.patch(`${c.ws}/notifications/settings`, { type: 'COMMENT', channel: 'inApp', on: false });
    await c.employee.post(`${c.ws}/notifications/read`);
    await c.admin.post(`${tasks}/${c.mine.id}/comments`, { body: 'Quiet one' });
    expect((await c.employee.get(`${c.ws}/notifications?show=unread`)).body.total).toBe(0);
  });
});

describe('import, export and reports', () => {
  const importRows = (rows: object[]) => c.admin.post(`${c.ws}/projects/${c.project.id}/import`, { rows });
  it('imports good rows and saves nothing when one row is wrong', async () => {
    expect((await importRows([{ title: 'Imported', status: 'in progress', priority: 'High', assignee: c.employee.email, due: '2030-05-01' }])).body).toEqual({ imported: 1 });
    const bad = await importRows([{ title: 'Fine' }, { title: 'Broken', status: 'Later' }]);
    expect(bad.status).toBe(400);
    expect(bad.body.error.message).toContain('Row 2');
    expect((await c.admin.get(`${tasks}?q=Fine`)).body.total).toBe(0);
  });
  it('exports a file that cannot run formulas', async () => {
    await add('=HYPERLINK("http://evil")');
    const { body, headers } = await c.admin.get<string>(`${c.ws}/export.csv`);
    expect(headers.get('content-type')).toContain('text/csv');
    expect(body).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(body).not.toMatch(/,"=/);
  });
  it('reports match the tasks', async () => {
    const all = (await c.admin.get(`${c.ws}/overview`)).body as { status: string }[];
    const { body } = await c.admin.get(`${c.ws}/reports`);
    expect(body.total).toBe(all.length);
    expect(body.finished).toBe(all.filter((t) => t.status === 'DONE').length);
    expect((await c.admin.get(`${c.ws}/workload`)).body.days).toHaveLength(10);
  });
});

describe('projects', () => {
  it('can be created by several people at the same moment', async () => {
    const made = await Promise.all(Array.from({ length: 6 }, (_, i) => (i % 2 ? c.admin : c.manager).post(`${c.ws}/projects`, { name: 'Same name' })));
    expect(made.map((r) => r.status)).toEqual(Array(6).fill(201));
    expect(new Set(made.map((r) => r.body.key)).size).toBe(6);
  });
  it('uses templates and unique keys', async () => {
    const one = (await c.admin.post(`${c.ws}/projects`, { name: 'Spring launch', template: 'launch' })).body;
    const two = (await c.admin.post(`${c.ws}/projects`, { name: 'Spring sale' })).body;
    expect([one.key, two.key]).toEqual(['SPR', 'SP1']);
    expect((await c.admin.get(`${tasks}?projectId=${one.id}`)).body.total).toBe(5);
  });
  it('gives and removes access', async () => {
    const p = `${c.ws}/projects/${c.hidden.id}`;
    await c.admin.post(`${p}/members`, { userId: c.employee.id });
    expect((await c.employee.get(`${c.ws}/projects`)).body.map((x: { name: string }) => x.name)).toContain('Hidden');
    await c.admin.del(`${p}/members/${c.employee.id}`);
    expect((await c.employee.get(`${c.ws}/projects`)).body.map((x: { name: string }) => x.name)).not.toContain('Hidden');
  });
  it('saves filters per person', async () => {
    const { body } = await c.lead.post(`${c.ws}/filters`, { name: 'Urgent', priority: 3 });
    expect((await c.lead.get(`${c.ws}/filters`)).body[0]).toMatchObject({ name: 'Urgent', query: { priority: 3 } });
    expect((await c.admin.get(`${c.ws}/filters`)).body).toHaveLength(0);
    await c.admin.del(`${c.ws}/filters/${body.id}`);
    expect((await c.lead.get(`${c.ws}/filters`)).body).toHaveLength(1);
  });
});
