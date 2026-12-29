import { describe, expect, it } from 'vitest';
import { ROLES, type Role } from './domain.js';
import { RIGHTS, can, countOwners, grantableRoles, managesProject, mayChangeMember, mayLead, rolesFor, seesAllAttendance, seesAllProjects, seesTeamAttendance, worksOnTask } from './policy.js';

const only = (...roles: Role[]) => ROLES.filter((r) => roles.includes(r));
const who = (test: (r: Role) => boolean) => ROLES.filter(test);
const FULL = { admins: 2, founders: 2 };

describe('role policy', () => {
  it('opens reports from team lead upwards', () => expect(who((r) => can(r, 'reports'))).toEqual(only('TEAM_LEAD', 'MANAGER', 'ADMIN', 'FOUNDER')));
  it('keeps projects for managers and up', () => expect(who((r) => can(r, 'projects.create'))).toEqual(only('MANAGER', 'ADMIN', 'FOUNDER')));
  it('keeps billing for admins and founders', () => expect(who((r) => can(r, 'billing.manage'))).toEqual(only('ADMIN', 'FOUNDER')));
  it('shows every project only to managers and up', () => expect(who(seesAllProjects)).toEqual(only('MANAGER', 'ADMIN', 'FOUNDER')));

  it('shows working hours to team leads and up, and everyone\'s only to HR, managers and up', () => {
    expect(who(seesTeamAttendance)).toEqual(ROLES.filter((r) => r !== 'EMPLOYEE'));
    expect(who(seesAllAttendance)).toEqual(only('HR', 'MANAGER', 'ADMIN', 'FOUNDER'));
    expect(who((r) => can(r, 'attendance.manage'))).toEqual(only('HR', 'ADMIN', 'FOUNDER'));
  });

  it('limits team leads to projects they lead', () => {
    expect(managesProject('TEAM_LEAD', true)).toBe(true);
    expect(managesProject('TEAM_LEAD', false)).toBe(false);
  });
  it('never lets an employee or HR manage a project, even if named lead', () => {
    expect((['EMPLOYEE', 'HR'] as const).map((r) => managesProject(r, true) || mayLead(r))).toEqual([false, false]);
  });
  it('lets an employee update only their own task', () => {
    expect(worksOnTask('EMPLOYEE', false, true)).toBe(true);
    expect(worksOnTask('EMPLOYEE', false, false)).toBe(false);
  });

  it('lets founders, admins and HR add people', () => expect(who((r) => can(r, 'members.manage'))).toEqual(only('HR', 'ADMIN', 'FOUNDER')));
  it('lets each of them hand out only the roles they may', () => {
    expect(grantableRoles('FOUNDER', FULL)).toEqual([...ROLES]);
    expect(grantableRoles('ADMIN', FULL)).toEqual(ROLES.filter((r) => r !== 'FOUNDER'));
    expect(grantableRoles('HR', { founders: 0 })).toEqual(['EMPLOYEE', 'TEAM_LEAD', 'MANAGER']);
    expect((['MANAGER', 'TEAM_LEAD', 'EMPLOYEE'] as const).map((r) => grantableRoles(r, { founders: 0 }))).toEqual([[], [], []]);
  });
  it('lets an admin name the first founder, even when they are the only admin', () => {
    expect(grantableRoles('ADMIN', { founders: 0 })).toContain('FOUNDER');
    expect(rolesFor('ADMIN', 'ADMIN', { admins: 1, founders: 0 })).toEqual(['ADMIN', 'FOUNDER']);
    expect(rolesFor('ADMIN', 'ADMIN', { admins: 1, founders: 1 })).not.toContain('FOUNDER');
  });
  it('protects founders from everyone but founders, and the last one from everyone', () => {
    expect(who((r) => mayChangeMember(r, 'FOUNDER', FULL))).toEqual(['FOUNDER']);
    expect(who((r) => mayChangeMember(r, 'FOUNDER', { admins: 2, founders: 1 }))).toEqual([]);
  });
  it('protects the last admin while there is no founder', () => {
    expect(mayChangeMember('ADMIN', 'ADMIN', { admins: 1, founders: 0 })).toBe(false);
    expect(mayChangeMember('ADMIN', 'ADMIN', { admins: 2, founders: 0 })).toBe(true);
    expect(mayChangeMember('FOUNDER', 'ADMIN', { admins: 1, founders: 1 })).toBe(true);
  });
  it('lets HR change people up to manager, and nobody else', () => expect(ROLES.filter((r) => mayChangeMember('HR', r, FULL))).toEqual(only('EMPLOYEE', 'TEAM_LEAD', 'MANAGER')));
  it('stops managers and below from changing anyone', () => {
    for (const actor of ['MANAGER', 'TEAM_LEAD', 'EMPLOYEE'] as const) expect(ROLES.filter((r) => mayChangeMember(actor, r, FULL) || rolesFor(actor, r, FULL).length)).toEqual([]);
  });
  it('counts admins and founders', () => expect(countOwners(ROLES.map((role) => ({ role })))).toEqual({ admins: 1, founders: 1 }));
  it('has a value for every role in each row', () => expect(RIGHTS.every((r) => r.length === ROLES.length + 1)).toBe(true));
});
