/** Values shared by the API and the web app. Change them here and both sides follow. */

export const APP_NAME = 'Taskmarg';

/** From least to most. HR stands beside this ladder: its extra rights are listed in policy.ts. */
export const ROLES = ['EMPLOYEE', 'HR', 'TEAM_LEAD', 'MANAGER', 'ADMIN', 'FOUNDER'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = { FOUNDER: 'Founder', ADMIN: 'Admin', MANAGER: 'Manager', TEAM_LEAD: 'Team lead', HR: 'HR', EMPLOYEE: 'Employee' };
/** The role inside a sentence: "team lead", but "HR". */
export const roleName = (role: Role): string => (role === 'HR' ? 'HR' : ROLE_LABEL[role].toLowerCase());
export const ROLE_ABOUT: Record<Role, string> = {
  FOUNDER: 'Owns the organization. Can do everything, and only a founder can change another founder.',
  ADMIN: 'Runs the organization: adds people, decides roles, and manages billing and every project.',
  MANAGER: 'Creates projects and assigns work.',
  TEAM_LEAD: 'Runs the projects they lead and the tasks inside them.',
  HR: 'Adds and removes employees, team leads and managers, and corrects everyone\'s attendance.',
  EMPLOYEE: 'Sees their projects and updates their own tasks.',
};

export const STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'] as const;
export type TaskStatus = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<TaskStatus, string> = { TODO: 'To do', IN_PROGRESS: 'In progress', IN_REVIEW: 'In review', DONE: 'Done' };

export const PRIORITY_LABEL = ['None', 'Low', 'Medium', 'High'] as const;
export const LABELS = ['Planning', 'Content', 'Design', 'Engineering', 'Quality', 'Research'] as const;

/** Project colours with the text colour that stays readable on each. */
export const PROJECT_COLORS = [
  { color: '#00B3CC', on: '#10133A' },
  { color: '#00835B', on: '#FFFFFF' },
  { color: '#FF5FA2', on: '#10133A' },
  { color: '#FF8A1F', on: '#10133A' },
  { color: '#7A35E8', on: '#FFFFFF' },
  { color: '#2733E6', on: '#FFFFFF' },
  { color: '#9A3412', on: '#FFFFFF' },
  { color: '#52606D', on: '#FFFFFF' },
] as const;
export const textOn = (color: string): string => PROJECT_COLORS.find((c) => c.color === color)?.on ?? '#FFFFFF';

export const PEOPLE_COLORS = ['#2733E6', '#00835B', '#FF5FA2', '#9A3412', '#7A35E8', '#00B3CC', '#FF8A1F', '#52606D'] as const;

export const NOTIFICATION_TYPES = ['MENTION', 'ASSIGNED', 'COMMENT', 'REVIEW', 'DUE', 'DIGEST'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export const NOTIFICATION_LABEL: Record<NotificationType, string> = {
  MENTION: 'Someone mentions me',
  ASSIGNED: 'A task is assigned to me',
  COMMENT: 'Someone comments on my task',
  REVIEW: 'A task in my project needs review',
  DUE: 'A task I own is due or late',
  DIGEST: 'Daily summary at 9:00',
};
export type NotificationPrefs = Record<NotificationType, { inApp: boolean; email: boolean }>;
export const DEFAULT_PREFS: NotificationPrefs = {
  MENTION: { inApp: true, email: true },
  ASSIGNED: { inApp: true, email: true },
  COMMENT: { inApp: true, email: false },
  REVIEW: { inApp: true, email: false },
  DUE: { inApp: true, email: true },
  DIGEST: { inApp: false, email: false },
};

/** Longest end-of-day report, in characters. */
export const EOD_MAX = 5000;

/** Quick answers people can put on a chat message. */
export const REACTIONS = ['👍', '❤️', '😂', '🎉', '✅', '👀', '🙏', '🚀'] as const;

export const PLANS = ['FREE', 'PRO', 'BUSINESS'] as const;
export type Plan = (typeof PLANS)[number];
export interface PlanInfo { label: string; monthlyCents: number; members: number | null; projects: number | null; storageMb: number; features: string[] }
export const PLAN_INFO: Record<Plan, PlanInfo> = {
  FREE: { label: 'Free', monthlyCents: 0, members: 5, projects: 3, storageMb: 1024, features: ['Up to 5 members', '3 active projects', 'Board, calendar and team chat', '1 GB of files'] },
  PRO: { label: 'Pro', monthlyCents: 800, members: null, projects: null, storageMb: 10240, features: ['Unlimited members and projects', 'Timeline, workload and reports', 'Slack updates', '10 GB of files'] },
  BUSINESS: { label: 'Business', monthlyCents: 1500, members: null, projects: null, storageMb: 51200, features: ['Everything in Pro', 'Audit log', '50 GB of files'] },
};
export const YEARLY_DISCOUNT = 0.2;
export const priceCents = (plan: Plan, yearly: boolean): number => Math.round(PLAN_INFO[plan].monthlyCents * (yearly ? 1 - YEARLY_DISCOUNT : 1));
export const planHas = (plan: Plan, feature: 'insights' | 'slack' | 'audit'): boolean => (feature === 'audit' ? plan === 'BUSINESS' : plan !== 'FREE');

export const TEMPLATES = {
  blank: { name: 'Blank project', about: 'Start with four empty columns', tasks: [] as string[] },
  launch: { name: 'Product launch', about: 'Plan, build, test, announce', tasks: ['Agree goals and audience', 'Build the first version', 'Test with five customers', 'Write the announcement', 'Launch'] },
  client: { name: 'Client work', about: 'Brief, drafts, approval, handover', tasks: ['Agree the brief', 'First draft', 'Client review', 'Final changes', 'Hand over files'] },
  sprint: { name: 'Two-week sprint', about: 'Pick, build, review, reflect', tasks: ['Choose the work', 'Build', 'Review together', 'Fix what we found', 'Look back'] },
};
export type TemplateKey = keyof typeof TEMPLATES;
