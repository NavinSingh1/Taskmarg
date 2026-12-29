import { ROLES, type Role } from './domain.js';

/**
 * The single place that decides who may do what.
 * The API enforces these rules on every request. The web app uses them only to hide what would be refused.
 */
export const rank = (role: Role): number => ROLES.indexOf(role);

export type Capability =
  | 'reports' | 'workload' | 'projects.create' | 'projects.delete' | 'projects.assignLead' | 'members.manage'
  | 'attendance.manage' | 'announcements.post' | 'workspace.manage' | 'billing.manage' | 'integrations.manage' | 'audit.read' | 'messages.moderate';

const NEEDED: Record<Capability, Role> = {
  reports: 'TEAM_LEAD',
  workload: 'TEAM_LEAD',
  'projects.create': 'MANAGER',
  'projects.delete': 'MANAGER',
  'projects.assignLead': 'MANAGER',
  'members.manage': 'ADMIN', // whom they may add or change is decided by grantableRoles
  'attendance.manage': 'ADMIN',
  'announcements.post': 'MANAGER',
  'workspace.manage': 'ADMIN',
  'billing.manage': 'ADMIN',
  'integrations.manage': 'ADMIN',
  'audit.read': 'ADMIN',
  'messages.moderate': 'ADMIN',
};

/** What HR may do on top of an employee. */
const HR_EXTRA: readonly Capability[] = ['members.manage', 'attendance.manage'];

export const can = (role: Role, capability: Capability): boolean => rank(role) >= rank(NEEDED[capability]) || (role === 'HR' && HR_EXTRA.includes(capability));

/** Managers, admins and founders see every project. Everyone else sees the ones they lead, belong to or have a task in. */
export const seesAllProjects = (role: Role): boolean => rank(role) >= rank('MANAGER');

/** HR, managers, admins and founders see everyone's working hours and EOD reports. Team leads see the people in projects they lead, and everyone sees their own. */
export const seesAllAttendance = (role: Role): boolean => role === 'HR' || rank(role) >= rank('MANAGER');
export const seesTeamAttendance = (role: Role): boolean => seesAllAttendance(role) || rank(role) >= rank('TEAM_LEAD');

/** Who can be named lead of a project. */
export const mayLead = (role: Role): boolean => rank(role) >= rank('TEAM_LEAD');

/** Create, assign, schedule and delete tasks. Team leads only inside projects they lead. */
export const managesProject = (role: Role, isLead: boolean): boolean => rank(role) >= rank('MANAGER') || (role === 'TEAM_LEAD' && isLead);

/** Update status, steps and description. */
export const worksOnTask = (role: Role, isLead: boolean, isAssignee: boolean): boolean => managesProject(role, isLead) || isAssignee;

/** Fields an assignee may change without managing the project. */
export const ASSIGNEE_FIELDS = ['status', 'description'] as const;

/** How many people hold the two top roles. They decide who may be changed. */
export interface Owners { admins: number; founders: number }
export const countOwners = (people: { role: Role }[]): Owners => ({ admins: people.filter((p) => p.role === 'ADMIN').length, founders: people.filter((p) => p.role === 'FOUNDER').length });

/**
 * Roles this person may give to someone. For everyone not listed here, roles are read-only.
 * Founders are named by founders. Only while there is none may an admin name the first one.
 */
export function grantableRoles(role: Role, { founders }: Pick<Owners, 'founders'>): Role[] {
  if (role === 'FOUNDER') return [...ROLES];
  if (role === 'ADMIN') return ROLES.filter((r) => r !== 'FOUNDER' || founders === 0);
  if (role === 'HR') return ['EMPLOYEE', 'TEAM_LEAD', 'MANAGER'];
  return [];
}

/** May `actor` change or remove `target`? The last founder, and the last admin where there is no founder, always stay. */
export function mayChangeMember(actor: Role, target: Role, owners: Owners): boolean {
  if (target === 'FOUNDER') return actor === 'FOUNDER' && owners.founders > 1;
  if (target === 'ADMIN' && owners.admins + owners.founders < 2) return false;
  return grantableRoles(actor, owners).includes(target);
}

/** Roles `actor` may move `target` to. The only admin cannot step down, but can become the first founder. */
export function rolesFor(actor: Role, target: Role, owners: Owners): Role[] {
  if (mayChangeMember(actor, target, owners)) return grantableRoles(actor, owners);
  return actor === 'ADMIN' && target === 'ADMIN' && owners.founders === 0 ? ['ADMIN', 'FOUNDER'] : [];
}

/** Rows of the permissions table: label, then one value per role in the order of ROLES. Empty means no. */
export const RIGHTS: [string, ...string[]][] = [
  ['See projects', 'Theirs', 'Theirs', 'Theirs', 'All', 'All', 'All'],
  ['Update task status and steps', 'Own tasks', 'Own tasks', 'Projects they lead', 'All', 'All', 'All'],
  ['Create, assign and delete tasks', '', '', 'Projects they lead', 'All', 'All', 'All'],
  ['Change dates and priorities', '', '', 'Projects they lead', 'All', 'All', 'All'],
  ['Chat and comment', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes'],
  ['Post announcements', '', '', '', 'Yes', 'Yes', 'Yes'],
  ['Reports and workload', '', '', 'Their projects', 'All', 'All', 'All'],
  ['See clock-in times and EOD reports', 'Own', 'All', 'Projects they lead', 'All', 'All', 'All'],
  ['Correct clock-in and clock-out times', '', 'Everyone', '', '', 'Everyone', 'Everyone'],
  ['Create and delete projects', '', '', '', 'Yes', 'Yes', 'Yes'],
  ['Add people to projects and remove them', '', '', 'Projects they lead', 'All', 'All', 'All'],
  ['Add people to the organization and remove them', '', 'Up to manager', '', '', 'All but founders', 'Everyone'],
  ['Change roles', '', 'Up to manager', '', '', 'All but founders', 'Everyone'],
  ['Organization settings, billing and apps', '', '', '', '', 'Yes', 'Yes'],
];
