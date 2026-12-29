import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Client, type Company, company, start, stop } from './harness.js';

let c: Company;
let rival: Company;
beforeAll(async () => { await start(); c = await company('Home'); rival = await company('Rival'); });
afterAll(stop);

const each = async (run: (who: Client) => Promise<{ status: number }>) => Promise.all([c.employee, c.hr, c.lead, c.manager, c.admin, c.founder].map(async (who) => (await run(who)).status));

describe('what each role can reach (employee, HR, team lead, manager, admin, founder)', () => {
  it('projects', async () => {
    const seen = await Promise.all([c.employee, c.hr, c.lead, c.manager, c.admin, c.founder].map(async (w) => (await w.get(`${c.ws}/projects`)).body.length));
    expect(seen).toEqual([1, 0, 1, 2, 2, 2]);
  });
  it('reports and workload', async () => {
    expect(await each((w) => w.get(`${c.ws}/reports`))).toEqual([403, 403, 200, 200, 200, 200]);
    expect(await each((w) => w.get(`${c.ws}/workload`))).toEqual([403, 403, 200, 200, 200, 200]);
    expect(await each((w) => w.get(`${c.ws}/export.csv`))).toEqual([403, 403, 200, 200, 200, 200]);
  });
  it('billing, audit log, Slack and workspace name', async () => {
    expect(await each((w) => w.get(`${c.ws}/billing`))).toEqual([403, 403, 403, 403, 200, 200]);
    expect(await each((w) => w.get(`${c.ws}/audit`))).toEqual([403, 403, 403, 403, 200, 200]);
    expect(await each((w) => w.get(`${c.ws}/integrations/slack`))).toEqual([403, 403, 403, 403, 200, 200]);
    expect(await each((w) => w.patch(c.ws, { name: 'Home' }))).toEqual([403, 403, 403, 403, 204, 204]);
  });
  it('creating projects', async () => expect(await each((w) => w.post(`${c.ws}/projects`, { name: 'New' }))).toEqual([403, 403, 403, 201, 201, 201]));
  it('creating tasks in a project the team lead leads', async () => expect(await each((w) => w.post(`${c.ws}/tasks`, { projectId: c.project.id, title: 'T' }))).toEqual([403, 404, 201, 201, 201, 201]));
  it('creating tasks in a project they cannot see', async () => expect(await each((w) => w.post(`${c.ws}/tasks`, { projectId: c.hidden.id, title: 'T' }))).toEqual([404, 404, 404, 201, 201, 201]));
  it('inviting people (HR, admin, founder)', async () => expect(await each((w) => w.post(`${c.ws}/invitations`, { email: `x${Math.random()}@example.com`, role: 'EMPLOYEE' }))).toEqual([403, 201, 403, 403, 201, 201]));
  it('changing organization details (admin only)', async () => expect(await each((w) => w.patch(c.ws, { industry: 'Education', country: 'India' }))).toEqual([403, 403, 403, 403, 204, 204]));
});

describe('employees', () => {
  const task = () => `${c.ws}/tasks/${c.mine.id}`;
  it('update status, steps and description of their own task', async () => {
    expect((await c.employee.patch(task(), { status: 'IN_PROGRESS', description: 'Started' })).status).toBe(200);
    expect((await c.employee.post(`${task()}/steps`, { text: 'First step' })).status).toBe(201);
    expect((await c.employee.post(`${task()}/move`, { status: 'IN_REVIEW' })).status).toBe(200);
  });
  it('cannot change its dates, priority, title or assignee, or delete it', async () => {
    for (const change of [{ due: '2030-01-01' }, { priority: 3 }, { title: 'Mine' }, { assigneeId: null }]) expect((await c.employee.patch(task(), change)).status).toBe(403);
    expect((await c.employee.del(task())).status).toBe(403);
  });
  it('cannot change someone else’s task but can comment on it', async () => {
    const other = `${c.ws}/tasks/${c.other.id}`;
    expect((await c.employee.patch(other, { status: 'DONE' })).status).toBe(403);
    expect((await c.employee.post(`${other}/move`, { status: 'DONE' })).status).toBe(403);
    expect((await c.employee.post(`${other}/steps`, { text: 'x' })).status).toBe(403);
    expect((await c.employee.post(`${other}/comments`, { body: 'Looks good' })).status).toBe(201);
  });
  it('cannot open tasks in projects they are not part of', async () => {
    expect((await c.employee.get(`${c.ws}/tasks/${c.secret.id}`)).status).toBe(404);
    expect(JSON.stringify((await c.employee.get(`${c.ws}/overview`)).body)).not.toContain('Secret task');
    expect((await c.employee.get(`${c.ws}/search?q=Secret`)).body.tasks).toHaveLength(0);
    expect((await c.employee.get(`${c.ws}/tasks?projectId=${c.hidden.id}`)).body.total).toBe(0);
  });
});

describe('people on several projects at once', () => {
  const change = (who: Client, person: Client, add: string[], remove: string[] = []) => who.patch(`${c.ws}/projects/members/${person.id}`, { add, remove });
  const names = async (who: Client) => (await who.get(`${c.ws}/projects`)).body.map((p: { name: string }) => p.name);
  let person: Client;
  let one: string;
  let two: string;
  beforeAll(async () => {
    person = await c.join('Pia Person', 'EMPLOYEE');
    [one, two] = await Promise.all(['Led one', 'Led two'].map(async (name) => {
      const { id } = (await c.admin.post(`${c.ws}/projects`, { name })).body;
      await c.admin.patch(`${c.ws}/projects/${id}`, { leadId: c.lead.id });
      return id as string;
    })) as [string, string];
  });

  it('works for admins, managers and the team lead, not employees', async () => {
    expect((await change(c.employee, person, [one])).status).toBe(404); // cannot see the project
    expect((await change(c.employee, person, [c.project.id])).status).toBe(403);
    for (const who of [c.admin, c.manager, c.lead]) {
      expect((await change(who, person, [one, two])).status).toBe(204);
      expect(await names(person)).toEqual(expect.arrayContaining(['Led one', 'Led two']));
      expect((await change(who, person, [], [one, two])).status).toBe(204);
      expect(await names(person)).toEqual([]);
    }
  });
  it('adds and removes in one step', async () => {
    await change(c.lead, person, [one]);
    expect((await change(c.lead, person, [two], [one])).status).toBe(204);
    expect(await names(person)).toEqual(['Led two']);
    await change(c.lead, person, [], [two]);
  });
  it('saves nothing when one project is not theirs to manage', async () => {
    expect((await change(c.lead, person, [one, c.hidden.id])).status).toBe(404);
    await change(c.admin, c.lead, [c.hidden.id]);
    expect((await change(c.lead, person, [one, c.hidden.id])).status).toBe(403);
    await change(c.admin, c.lead, [], [c.hidden.id]);
    expect(await names(person)).toEqual([]);
  });
  it('keeps people who lead the project or still have tasks in it', async () => {
    expect((await change(c.admin, c.lead, [], [one])).body).toMatchObject({ error: { code: 'is_lead' } });
    expect((await change(c.admin, c.employee, [], [c.project.id])).body).toMatchObject({ error: { code: 'has_tasks' } });
  });
  it('refuses people and projects from another organization', async () => {
    expect((await change(c.admin, rival.employee, [one])).status).toBe(404);
    expect((await change(c.admin, person, [rival.project.id])).status).toBe(404);
  });
  it('refuses the same project in both lists', async () => expect((await change(c.admin, person, [one], [one])).status).toBe(400));
});

describe('changing roles', () => {
  const role = (who: Client, target: Client, value: string) => who.patch(`${c.ws}/members/${target.id}`, { role: value });
  it('nobody can raise their own role', async () => {
    expect((await role(c.employee, c.employee, 'ADMIN')).status).toBe(403);
    expect((await role(c.lead, c.lead, 'MANAGER')).status).toBe(403);
    expect((await role(c.manager, c.manager, 'ADMIN')).status).toBe(403);
  });
  it('managers and below cannot change roles', async () => {
    expect((await role(c.manager, c.employee, 'TEAM_LEAD')).status).toBe(403);
    expect((await role(c.lead, c.employee, 'TEAM_LEAD')).status).toBe(403);
    expect((await role(c.manager, c.admin, 'EMPLOYEE')).status).toBe(403);
    expect((await c.manager.post(`${c.ws}/invitations`, { email: 'boss@example.com', role: 'ADMIN' })).status).toBe(403);
    expect((await c.manager.del(`${c.ws}/members/${c.employee.id}`)).status).toBe(403);
    expect((await role(c.admin, c.employee, 'TEAM_LEAD')).status).toBe(204);
    expect((await role(c.admin, c.employee, 'EMPLOYEE')).status).toBe(204);
  });
  it('HR adds, changes and removes people up to manager, and nobody above', async () => {
    const temp = await c.join('Tim Temp', 'EMPLOYEE');
    for (const value of ['TEAM_LEAD', 'MANAGER', 'EMPLOYEE']) expect((await role(c.hr, temp, value)).status).toBe(204);
    for (const value of ['HR', 'ADMIN', 'FOUNDER']) {
      expect((await role(c.hr, temp, value)).status).toBe(403);
      expect((await role(c.hr, c.hr, value === 'HR' ? 'MANAGER' : value)).status).toBe(403);
      expect((await c.hr.post(`${c.ws}/invitations`, { email: 'up@example.com', role: value })).status).toBe(403);
    }
    for (const person of [c.admin, c.founder]) {
      expect((await role(c.hr, person, 'EMPLOYEE')).status).toBe(403);
      expect((await c.hr.del(`${c.ws}/members/${person.id}`)).status).toBe(403);
    }
    // HR cannot lead projects, so a project led by the person leaving goes to the founder.
    await role(c.hr, temp, 'TEAM_LEAD');
    const { id } = (await c.admin.post(`${c.ws}/projects`, { name: 'Handed over' })).body;
    await c.admin.patch(`${c.ws}/projects/${id}`, { leadId: temp.id });
    expect((await c.hr.del(`${c.ws}/members/${temp.id}`)).status).toBe(204);
    expect((await c.admin.get(`${c.ws}/projects`)).body.find((p: { id: string }) => p.id === id).leadId).toBe(c.founder.id);
  });
  it('only founders name and change founders', async () => {
    expect((await role(c.admin, c.manager, 'FOUNDER')).status).toBe(403);
    expect((await role(c.admin, c.admin, 'FOUNDER')).status).toBe(403);
    expect((await role(c.admin, c.founder, 'EMPLOYEE')).status).toBe(403);
    expect((await c.admin.del(`${c.ws}/members/${c.founder.id}`)).status).toBe(403);
    expect((await role(c.founder, c.founder, 'ADMIN')).body.error.message).toContain('only founder');
    const second = await c.join('Sol Second', 'FOUNDER');
    expect((await role(second, c.founder, 'ADMIN')).status).toBe(204);
    expect((await role(second, c.founder, 'FOUNDER')).status).toBe(204);
    expect((await c.founder.del(`${c.ws}/members/${second.id}`)).status).toBe(204);
  });
  it('HR cannot be made project lead', async () => expect((await c.admin.patch(`${c.ws}/projects/${c.project.id}`, { leadId: c.hr.id })).status).toBe(400));
  it('an employee cannot be made project lead', async () => expect((await c.admin.patch(`${c.ws}/projects/${c.project.id}`, { leadId: c.employee.id })).status).toBe(400));
  it('takes effect at once', async () => {
    const temp = await c.join('Tia Temp', 'MANAGER');
    expect((await temp.get(`${c.ws}/reports`)).status).toBe(200);
    await role(c.admin, temp, 'EMPLOYEE');
    expect((await temp.get(`${c.ws}/reports`)).status).toBe(403);
    await c.admin.del(`${c.ws}/members/${temp.id}`);
    expect((await temp.get(c.ws)).status).toBe(404);
  });
});

describe('another company', () => {
  it('cannot read or change anything, even with known ids', async () => {
    const outsider = rival.admin;
    for (const path of ['', '/members', '/projects', '/overview', '/tasks', '/channels', '/reports', '/billing', '/audit', '/export.csv', `/tasks/${c.mine.id}`, `/projects/${c.project.id}/files`]) expect((await outsider.get(c.ws + path)).status, path).toBe(404);
    expect((await outsider.patch(c.ws, { name: 'Hacked' })).status).toBe(404);
  });
  it('cannot reach records through its own workspace address', async () => {
    const outsider = rival.admin;
    expect((await outsider.get(`${rival.ws}/tasks/${c.mine.id}`)).status).toBe(404);
    expect((await outsider.patch(`${rival.ws}/tasks/${c.mine.id}`, { title: 'Hacked' })).status).toBe(404);
    expect((await outsider.del(`${rival.ws}/projects/${c.project.id}`)).status).toBe(404);
    expect((await outsider.post(`${rival.ws}/tasks`, { projectId: c.project.id, title: 'x' })).status).toBe(404);
    expect((await outsider.patch(`${rival.ws}/tasks/${rival.mine.id}`, { assigneeId: c.employee.id })).status).toBe(404);
    expect((await outsider.patch(`${rival.ws}/tasks/${rival.mine.id}`, { dependsOnId: c.mine.id })).status).toBe(400);
    expect((await outsider.post(`${rival.ws}/channels/direct`, { userId: c.admin.id })).status).toBe(404);
    const channel = (await c.admin.get(`${c.ws}/channels`)).body[0].id;
    expect((await outsider.get(`${rival.ws}/channels/${channel}/messages`)).status).toBe(404);
  });
});
