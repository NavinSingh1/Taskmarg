import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io } from 'socket.io-client';
import { type Client, type Company, ORIGIN, base, company, start, stop } from './harness.js';

let c: Company;
let rival: Company;
beforeAll(async () => { await start(); c = await company('Home'); rival = await company('Rival'); });
afterAll(stop);

const at = (path = '') => `${c.ws}/attendance${path}`;
const names = async (who: Client, query = '') => (await who.get(at(query))).body.items.map((e: { user: { name: string } }) => e.user.name).sort();

describe('a working day', () => {
  it('cannot end before it starts', async () => expect((await c.employee.post(at('/clock-out'), { report: 'Done' })).body.error.code).toBe('not_clocked_in'));

  it('starts once, even with several clicks at the same moment', async () => {
    const tries = await Promise.all(Array.from({ length: 5 }, () => c.employee.post(at('/clock-in'))));
    expect(tries.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    const { open } = (await c.employee.get(at('/me'))).body;
    expect(open).toMatchObject({ clockOut: null, report: '', user: { id: c.employee.id } });
    expect((await c.manager.get(at())).body.items[0]).toMatchObject({ id: open.id, clockOut: null });
  });

  it('needs an EOD report to end', async () => {
    for (const body of [{}, { report: '   ' }, { report: 'x'.repeat(5001) }, { report: 'ok', clockIn: '2020-01-01' }]) expect((await c.employee.post(at('/clock-out'), body)).status).toBe(400);
    expect((await c.employee.get(at('/me'))).body.open).not.toBeNull();
  });

  it('ends with the report, which is on the list at once', async () => {
    const done = await c.employee.post(at('/clock-out'), { report: ' Fixed the login page\nWrote tests ' });
    expect(done.status).toBe(200);
    expect((await c.employee.get(at('/me'))).body.open).toBeNull();
    const [entry] = (await c.manager.get(at())).body.items;
    expect(entry).toEqual(done.body);
    expect(entry.report).toBe('Fixed the login page\nWrote tests');
    expect(new Date(entry.clockOut).getTime()).toBeGreaterThanOrEqual(new Date(entry.clockIn).getTime());
    expect((await c.employee.post(at('/clock-out'), { report: 'Again' })).status).toBe(409);
  });
});

describe('who sees which working days', () => {
  beforeAll(async () => {
    for (const who of [c.lead, c.manager, c.hr, c.admin, c.founder]) expect((await who.post(at('/clock-in'))).status).toBe(201);
    const stranger = await c.join('Sam Stranger', 'EMPLOYEE'); // in no project
    expect((await stranger.post(at('/clock-in'))).status).toBe(201);
  });
  const all = ['Ada Admin', 'Eve Employee', 'Fay Founder', 'Hana People', 'Leo Lead', 'Mia Manager', 'Sam Stranger'];

  it('employees see only their own', async () => {
    expect(await names(c.employee)).toEqual(['Eve Employee']);
    expect(await names(c.employee, `?userId=${c.lead.id}`)).toEqual([]);
  });
  it('team leads also see people in projects they lead', async () => {
    expect(await names(c.lead)).toEqual(['Eve Employee', 'Leo Lead']);
    expect(await names(c.lead, `?userId=${c.admin.id}`)).toEqual([]);
  });
  it('HR, managers, admins and founders see everyone', async () => {
    expect(await names(c.manager)).toEqual(all);
    expect(await names(c.admin)).toEqual(all);
    expect(await names(c.hr)).toEqual(all);
    expect(await names(c.founder)).toEqual(all);
  });
  it('filters by person and day', async () => {
    expect(await names(c.admin, `?userId=${c.employee.id}`)).toEqual(['Eve Employee']);
    const { day } = (await c.admin.get(at())).body.items[0];
    expect(await names(c.admin, `?day=${day}`)).toEqual(all);
    expect(await names(c.admin, '?day=2020-01-01')).toEqual([]);
    expect((await c.admin.get(at('?day=2026-02-31'))).status).toBe(400);
  });
  it('another company sees nothing', async () => {
    expect((await rival.admin.get(at())).status).toBe(404);
    expect((await rival.admin.post(at('/clock-in'))).status).toBe(404);
    expect((await rival.admin.get(`${rival.ws}/attendance`)).body.items).toEqual([]);
  });
});

describe('correcting times', () => {
  const HOUR = 3_600_000;
  const before = (ms: number) => new Date(Date.now() - ms).toISOString();
  const entry = async (who: Client) => (await c.founder.get(at(`?userId=${who.id}`))).body.items[0];
  const fix = (who: Client, id: string, body: object) => who.patch(at(`/${id}`), body);

  it('is for HR, admins and founders, for anyone', async () => {
    for (const target of [c.employee, c.hr, c.founder]) {
      const { id } = await entry(target);
      for (const who of [c.employee, c.lead, c.manager]) expect((await fix(who, id, { clockIn: before(HOUR) })).status).toBe(403);
      for (const who of [c.hr, c.admin, c.founder]) expect((await fix(who, id, { clockIn: before(HOUR) })).status).toBe(200);
    }
    expect((await rival.hr.patch(`${rival.ws}/attendance/${(await entry(c.employee)).id}`, { clockIn: before(HOUR) })).status).toBe(404);
  });
  it('changes only what is sent and keeps the report and an audit record', async () => {
    const old = await entry(c.employee);
    const clockIn = before(9 * HOUR);
    const { body } = await fix(c.hr, old.id, { clockIn });
    expect(body).toEqual({ ...old, clockIn });
    expect(await entry(c.employee)).toEqual(body);
    const [log] = (await c.admin.get(`${c.ws}/audit`)).body;
    expect(log).toMatchObject({ action: 'attendance.corrected', actorName: 'Hana People' });
    expect(log.detail).toContain('Eve Employee');
  });
  it('ends a day nobody clocked out of', async () => {
    const { id, clockOut } = await entry(c.lead);
    expect(clockOut).toBeNull();
    expect((await fix(c.hr, id, { clockIn: before(3 * HOUR), clockOut: before(HOUR) })).status).toBe(200);
    expect((await c.lead.get(at('/me'))).body.open).toBeNull();
    expect((await c.lead.post(at('/clock-in'))).status).toBe(201);
    expect((await c.lead.post(at('/clock-out'), { report: 'Done' })).status).toBe(200);
  });
  it('moves an entry to another day', async () => {
    const { id } = await entry(c.manager);
    const day = before(48 * HOUR).slice(0, 10);
    expect((await fix(c.hr, id, { clockIn: before(48 * HOUR), clockOut: before(40 * HOUR), day })).body.day).toBe(day);
    expect((await fix(c.hr, id, { day: '2020-01-01' })).status).toBe(400);
  });
  it('refuses times that make no sense', async () => {
    const { id } = await entry(c.employee);
    for (const body of [{ clockOut: before(20 * HOUR) }, { clockIn: before(-HOUR) }, { clockOut: before(-HOUR) }, { clockIn: 'yesterday' }, { clockIn: '2026-99-01T09:00:00Z' }, { report: 'Rewritten' }]) expect((await fix(c.hr, id, body)).status, JSON.stringify(body)).toBe(400);
  });
});

it('tells only the people who may see it, live', async () => {
  const outsider = await c.join('Nora Nobody', 'EMPLOYEE');
  const heard: string[] = [];
  const sockets = await Promise.all([c.manager, c.lead, outsider].map(async (who) => {
    const s = io(base, { transports: ['websocket'], extraHeaders: { cookie: who.cookie, origin: ORIGIN }, auth: { workspaceId: c.id } });
    s.on('live', (e: { type: string }) => { if (e.type === 'attendance') heard.push(who.name); });
    await new Promise<void>((ok) => s.once('presence', () => ok()));
    return s;
  }));
  await c.employee.post(at('/clock-in'));
  await expect.poll(() => heard.length).toBeGreaterThanOrEqual(2);
  await new Promise((f) => setTimeout(f, 200));
  sockets.forEach((s) => s.disconnect());
  expect(heard.sort()).toEqual(['Leo Lead', 'Mia Manager']);
});

it('ends the open day of someone who is removed, and keeps it on record', async () => {
  const temp = await c.join('Tia Temp', 'EMPLOYEE');
  await temp.post(at('/clock-in'));
  expect((await c.admin.del(`${c.ws}/members/${temp.id}`)).status).toBeLessThan(300);
  const { items } = (await c.admin.get(at(`?userId=${temp.id}`))).body;
  expect(items).toHaveLength(1);
  expect(items[0].clockOut).not.toBeNull();
});
