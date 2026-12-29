'use client';
import { useQueryClient } from '@tanstack/react-query';
import type { TaskStatus } from '@trestle/shared';
import { useMemo } from 'react';
import { ApiError, api } from '@/lib/api';
import { short, today } from '@/lib/dates';
import type { Task, TaskDetail } from '@/lib/types';
import { useUi } from '@/components/ui/overlay';
import { keys } from './queries';

export type TaskPatch = Partial<Pick<Task, 'title' | 'status' | 'priority' | 'label' | 'start' | 'due' | 'assigneeId' | 'dependsOnId'>> & { description?: string };
export interface TaskActions {
  open: (id: string) => void;
  toggle: (task: Task) => void;
  update: (task: Task, patch: TaskPatch, done?: string) => Promise<boolean>;
  move: (task: Task, status: TaskStatus, beforeId?: string | null) => Promise<void>;
  reschedule: (task: Task, start: string, due: string) => void;
  remove: (task: Task) => Promise<void>;
}

/** Task changes show at once and are taken back if the server refuses them. */
export function useTaskActions(ws: string, open: (id: string) => void): TaskActions {
  const client = useQueryClient();
  const { toast, fail } = useUi();

  return useMemo(() => {
    const show = (id: string, patch: Partial<TaskDetail>) => {
      client.setQueryData<Task[]>(keys.tasks(ws), (l) => l?.map((t) => (t.id === id ? { ...t, ...patch } : t)).sort((a, b) => a.position - b.position));
      client.setQueryData<TaskDetail>(keys.task(ws, id), (t) => (t ? { ...t, ...patch } : t));
    };
    const refresh = (id?: string) => {
      for (const key of [keys.tasks(ws), ['ws', ws, 'page'], ['ws', ws, 'activity'], ['ws', ws, 'reports'], ['ws', ws, 'workload']]) void client.invalidateQueries({ queryKey: key });
      if (id) void client.invalidateQueries({ queryKey: keys.task(ws, id) });
    };
    /** Changes still on their way, by task. One task sends one change at a time, so quick edits never conflict with each other. */
    const queue = new Map<string, { patches: Partial<TaskDetail>[]; last: Promise<unknown> }>();
    /** Shows the change at once, sends it after earlier ones, and settles on what the server says. */
    const change = async (task: Task, patch: Partial<TaskDetail>, send: (version: number) => Promise<Task>): Promise<boolean> => {
      const line = queue.get(task.id) ?? { patches: [], last: Promise.resolve() };
      queue.set(task.id, line);
      line.patches.push(patch);
      await client.cancelQueries({ queryKey: keys.tasks(ws) });
      show(task.id, patch);
      const before = line.last;
      const run = (async () => {
        await before;
        let ok = true;
        try {
          const saved = await send(latest(task).version);
          line.patches.splice(line.patches.indexOf(patch), 1);
          show(task.id, Object.assign({}, saved, ...line.patches));
        } catch (e) {
          ok = false;
          line.patches.splice(line.patches.indexOf(patch), 1);
          show(task.id, Object.fromEntries(Object.keys(patch).filter((k) => k in task).map((k) => [k, task[k as keyof Task]])));
          fail(e);
        }
        if (!line.patches.length) { queue.delete(task.id); refresh(task.id); }
        return ok;
      })();
      line.last = run;
      return run;
    };
    /** The newest copy, so an undo or a second change does not look like a conflict. */
    const latest = (task: Task) => client.getQueryData<Task[]>(keys.tasks(ws))?.find((t) => t.id === task.id) ?? task;

    const actions: TaskActions = {
      open,
      async update(old, patch, done) {
        const task = latest(old);
        const completedOn = patch.status ? { completedOn: patch.status === 'DONE' ? today() : null } : {};
        const ok = await change(task, { ...patch, ...completedOn }, (version) => api.patch<Task>(`/workspaces/${ws}/tasks/${task.id}`, { ...patch, version }));
        if (ok && done) toast(done);
        return ok;
      },
      async toggle(task) {
        const before = task.status;
        const status: TaskStatus = before === 'DONE' ? 'TODO' : 'DONE';
        if (await actions.update(task, { status })) toast(status === 'DONE' ? `${task.title} is done` : `${task.title} is open again`, () => void actions.update(task, { status: before }));
      },
      async move(old, status, beforeId = null) {
        const task = latest(old);
        const column = (client.getQueryData<Task[]>(keys.tasks(ws)) ?? []).filter((t) => t.projectId === task.projectId && t.status === status && t.id !== task.id);
        const index = beforeId ? column.findIndex((t) => t.id === beforeId) : -1;
        const position = index < 0 ? (column.at(-1)?.position ?? 0) + 1024 : ((column[index - 1]?.position ?? column[index]!.position - 2048) + column[index]!.position) / 2;
        await change(task, { status, position }, () => api.post<Task>(`/workspaces/${ws}/tasks/${task.id}/move`, { status, beforeId }));
      },
      async reschedule(task, start, due) {
        const was = { start: task.start, due: task.due };
        if (await actions.update(task, { start, due })) toast(`Now ${short(start)} to ${short(due)}`, () => void actions.update(task, was));
      },
      async remove(task) {
        try {
          await api.delete(`/workspaces/${ws}/tasks/${task.id}`);
          client.setQueryData<Task[]>(keys.tasks(ws), (l) => l?.filter((t) => t.id !== task.id));
          refresh();
          toast('Task deleted', () => void api.post(`/workspaces/${ws}/tasks/${task.id}/restore`).then(() => refresh(task.id)).catch(fail));
        } catch (e) {
          fail(e instanceof ApiError && e.status === 404 ? new ApiError(404, 'gone', 'That task was already deleted.') : e);
        }
      },
    };
    return actions;
  }, [client, ws, open, toast, fail]);
}
