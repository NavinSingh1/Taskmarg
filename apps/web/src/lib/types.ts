import type { NotificationType, Plan, Role, TaskStatus } from '@trestle/shared';

/** Shapes the API answers with. */
export interface Named { id: string; name: string }
export interface Person extends Named { email: string; role: Role; jobTitle: string; color: string }
export interface Organization { industry: string; teamSize: string; country: string; website: string; phone: string; address: string }
export interface WorkspaceDetail extends Named { plan: Plan; isDemo: boolean; role: Role; me: Named & { email: string }; organization: Organization; people: Person[] }
export interface Me { user: Named & { email: string }; workspaces: { id: string; name: string; role: Role; isDemo: boolean }[] }
export interface Project extends Named { key: string; about: string; color: string; isPrivate: boolean; leadId: string | null; team: string[] }
export interface Task {
  id: string; code: string; projectId: string; title: string; status: TaskStatus; priority: number; label: string; start: string; due: string; completedOn: string | null;
  assigneeId: string | null; dependsOnId: string | null; position: number; version: number; stepsDone: number; stepsTotal: number; comments: number; files: number;
}
export interface FileInfo { id: string; fileName: string; size: number; createdAt: string; uploaderId: string | null }
export interface ProjectFile extends FileInfo { task: { id: string; title: string } }
export interface TaskDetail extends Task {
  description: string;
  steps: { id: string; text: string; done: boolean }[];
  commentList: { id: string; body: string; createdAt: string; author: Named | null; files: SentFile[] }[];
  attachments: FileInfo[];
  history: { id: string; text: string; createdAt: string; actor: Named | null }[];
  dependents: { id: string; title: string }[];
  dependsOn: { id: string; title: string } | null;
  leadId: string | null;
  may: { manage: boolean; work: boolean };
}
export interface Page<T> { items: T[]; total: number; page: number; pages: number }
export interface Activity { id: string; text: string; createdAt: string; projectId: string | null; actor: Named | null; task: { id: string; title: string } | null }
export interface Channel { id: string; type: 'ANNOUNCEMENTS' | 'GENERAL' | 'PROJECT' | 'DIRECT' | 'GROUP'; projectId: string | null; userId: string | null; name: string; unread: number; lastAt: string | null; canPost: boolean; muted: boolean; readAt: string | null; ownerId: string | null; memberIds: string[] }
/** A file sent with a comment or chat message. */
export interface SentFile { id: string; fileName: string; mimeType: string; size: number }
export interface Message {
  id: string; author: Named | null; body: string; removed: boolean; files: SentFile[]; createdAt: string;
  edited: boolean; pinned: boolean; taskId: string | null; threadId: string | null; replies: number;
  replyTo: { id: string; author: Named | null; text: string } | null;
  reactions: { emoji: string; userIds: string[] }[];
}
export interface FoundMessage { id: string; text: string; threadId: string | null; channelId: string; createdAt: string; author: Named | null }
export interface Found { tasks: { id: string; code: string; title: string }[]; projects: { id: string; name: string; key: string }[]; people: Named[]; messages: FoundMessage[] }
export interface Notice { id: string; type: NotificationType; text: string; taskId: string | null; channelId: string | null; actor: Named | null; read: boolean; createdAt: string }
export interface Reports { total: number; finished: number; expected: number; weeks: { day: string; planned: number; finished: number | null }[]; people: { userId: string; open: number; late: number }[] }
export interface Workload { days: string[]; people: { userId: string; days: string[][] }[] }
/** One working day. `clockOut` is null while the person is working. */
export interface Attendance { id: string; day: string; clockIn: string; clockOut: string | null; report: string; user: Named }
export interface Billing {
  plan: Plan; provider: string; seats: number; storageBytes: number;
  subscription: { plan: Plan; yearly: boolean; seats: number; status: string; currentPeriodEnd: string | null } | null;
  invoices: { id: string; amountCents: number; currency: string; status: string; issuedAt: string }[];
}
export interface Config { demo: boolean; googleLogin: boolean; billingProvider: string; mailIsMock: boolean; maxUploadMb: number; aiSummary: boolean }
export interface SavedFilter { id: string; name: string; query: { q?: string; assigneeId?: string; priority?: number; label?: string } }
export interface Invitation { id: string; email: string; name: string; role: Role; expiresAt: string }
