'use client';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ApiError, api, authApi } from '@/lib/api';
import type { Activity, Attendance, Billing, Channel, Config, Found, Invitation, Me, Message, Notice, Page, Project, ProjectFile, Reports, SavedFilter, Task, TaskDetail, Workload, WorkspaceDetail } from '@/lib/types';
import type { NotificationPrefs } from '@trestle/shared';

/** Every workspace query starts with ['ws', id], so one call can refresh all of them. */
export const keys = {
  ws: (ws: string) => ['ws', ws] as const,
  detail: (ws: string) => ['ws', ws, 'detail'] as const,
  projects: (ws: string) => ['ws', ws, 'projects'] as const,
  tasks: (ws: string) => ['ws', ws, 'tasks'] as const,
  task: (ws: string, id: string) => ['ws', ws, 'task', id] as const,
  channels: (ws: string) => ['ws', ws, 'channels'] as const,
  messages: (ws: string, id: string) => ['ws', ws, 'messages', id] as const,
  reads: (ws: string, id: string) => ['ws', ws, 'reads', id] as const,
  notices: (ws: string) => ['ws', ws, 'notices'] as const,
  attendance: (ws: string) => ['ws', ws, 'attendance'] as const,
};
const at = (ws: string, path: string) => `/workspaces/${ws}${path}`;

export const retry = (count: number, e: unknown) => count < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500);

export const useSession = () => useQuery({ queryKey: ['session'], queryFn: authApi.session, staleTime: 60_000 });
export const useConfig = () => useQuery({ queryKey: ['config'], queryFn: () => api.get<Config>('/config'), staleTime: Infinity });
export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api.get<Me>('/me') });

export const useWorkspace = (ws: string) => useQuery({ queryKey: keys.detail(ws), queryFn: () => api.get<WorkspaceDetail>(at(ws, '')), enabled: !!ws });
export const useProjects = (ws: string) => useQuery({ queryKey: keys.projects(ws), queryFn: () => api.get<Project[]>(at(ws, '/projects')), enabled: !!ws });
export const useTasks = (ws: string) => useQuery({ queryKey: keys.tasks(ws), queryFn: () => api.get<Task[]>(at(ws, '/overview')), enabled: !!ws });

export const useTask = (ws: string, id: string, enabled = true) => useQuery({ enabled, queryKey: keys.task(ws, id), queryFn: () => api.get<TaskDetail>(at(ws, `/tasks/${id}`)) });
export const useTaskPage = (ws: string, params: string) => useQuery({ queryKey: ['ws', ws, 'page', params], queryFn: () => api.get<Page<Task>>(at(ws, `/tasks?${params}`)), placeholderData: keepPreviousData });
export const useActivity = (ws: string) => useQuery({ queryKey: ['ws', ws, 'activity'], queryFn: () => api.get<Activity[]>(at(ws, '/activity')) });
export const useProjectFiles = (ws: string, id: string) => useQuery({ queryKey: ['ws', ws, 'files', id], queryFn: () => api.get<ProjectFile[]>(at(ws, `/projects/${id}/files`)) });
export const useFilters = (ws: string) => useQuery({ queryKey: ['ws', ws, 'filters'], queryFn: () => api.get<SavedFilter[]>(at(ws, '/filters')) });

export const useReports = (ws: string) => useQuery({ queryKey: ['ws', ws, 'reports'], queryFn: () => api.get<Reports>(at(ws, '/reports')) });
export const useWorkload = (ws: string) => useQuery({ queryKey: ['ws', ws, 'workload'], queryFn: () => api.get<Workload>(at(ws, '/workload')) });

export const useMyAttendance = (ws: string) => useQuery({ queryKey: [...keys.attendance(ws), 'me'], queryFn: () => api.get<{ open: Attendance | null }>(at(ws, '/attendance/me')) });
export const useAttendance = (ws: string, { day, userId, page }: { day: string; userId: string; page: number }) => {
  const params = new URLSearchParams({ page: String(page), ...(day ? { day } : {}), ...(userId ? { userId } : {}) }).toString();
  return useQuery({ queryKey: [...keys.attendance(ws), 'list', params], queryFn: () => api.get<Page<Attendance>>(at(ws, `/attendance?${params}`)), placeholderData: keepPreviousData });
};

export const useChannels = (ws: string) => useQuery({ queryKey: keys.channels(ws), queryFn: () => api.get<Channel[]>(at(ws, '/channels')), enabled: !!ws });
/** A conversation, or one thread in it. Everything about a conversation's messages starts with the same key, so one call refreshes it all. */
export const useMessages = (ws: string, id: string, thread?: string) =>
  useInfiniteQuery({
    queryKey: thread ? [...keys.messages(ws, id), 'thread', thread] : keys.messages(ws, id),
    queryFn: ({ pageParam }) => api.get<{ items: Message[]; more: boolean }>(at(ws, `/channels/${id}/messages?${new URLSearchParams({ ...(pageParam ? { before: pageParam } : {}), ...(thread ? { thread } : {}) })}`)),
    initialPageParam: '',
    getNextPageParam: (last) => (last.more ? last.items[0]?.id : undefined),
  });
export const useMessage = (ws: string, channel: string, id: string) => useQuery({ queryKey: [...keys.messages(ws, channel), 'one', id], queryFn: () => api.get<Message>(at(ws, `/channels/${channel}/messages/${id}`)) });
export const usePins = (ws: string, id: string) => useQuery({ queryKey: [...keys.messages(ws, id), 'pins'], queryFn: () => api.get<Message[]>(at(ws, `/channels/${id}/pins`)) });
export const useReads = (ws: string, id: string) => useQuery({ queryKey: keys.reads(ws, id), queryFn: () => api.get<{ userId: string; readAt: string }[]>(at(ws, `/channels/${id}/reads`)) });
export const useSearch = (ws: string, q: string) => useQuery({ queryKey: ['ws', ws, 'search', q], queryFn: () => api.get<Found>(at(ws, `/search?q=${encodeURIComponent(q)}`)), enabled: q.length > 0, placeholderData: keepPreviousData });
export const useNotices = (ws: string, show: 'all' | 'unread', page: number) => useQuery({ queryKey: [...keys.notices(ws), show, page], queryFn: () => api.get<Page<Notice> & { unread: number }>(at(ws, `/notifications?show=${show}&page=${page}`)), enabled: !!ws, placeholderData: keepPreviousData });
export const usePrefs = (ws: string) => useQuery({ queryKey: ['ws', ws, 'prefs'], queryFn: () => api.get<NotificationPrefs>(at(ws, '/notifications/settings')) });

export const useInvitations = (ws: string, enabled: boolean) => useQuery({ queryKey: ['ws', ws, 'invitations'], queryFn: () => api.get<Invitation[]>(at(ws, '/invitations')), enabled });
export const useBilling = (ws: string) => useQuery({ queryKey: ['ws', ws, 'billing'], queryFn: () => api.get<Billing>(at(ws, '/billing')) });
export const useSlack = (ws: string) => useQuery({ queryKey: ['ws', ws, 'slack'], queryFn: () => api.get<{ connected: boolean }>(at(ws, '/integrations/slack')) });
export const useAudit = (ws: string, enabled: boolean) => useQuery({ queryKey: ['ws', ws, 'audit'], queryFn: () => api.get<{ id: string; actorName: string; action: string; detail: string; createdAt: string }[]>(at(ws, '/audit')), enabled });
