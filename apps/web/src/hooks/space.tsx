'use client';
import { type Capability, type Plan, type Role, can, managesProject, rank, worksOnTask } from '@trestle/shared';
import { type ReactNode, createContext, useContext } from 'react';
import type { Person, Project, Task, WorkspaceDetail } from '@/lib/types';
import type { TaskActions } from './task-actions';

/**
 * The open workspace: its data, what I may do, and the actions on tasks.
 * The website shows the same screens with the sample company, where the actions do nothing.
 */
export interface Space {
  id: string; name: string; plan: Plan; isDemo: boolean; role: Role; me: Person;
  people: Person[]; projects: Project[]; tasks: Task[];
  person: (id: string | null | undefined) => Person | undefined;
  project: (id: string | null | undefined) => Project | undefined;
  task: (id: string | null | undefined) => Task | undefined;
  tasksOf: (projectId: string) => Task[];
  can: (what: Capability) => boolean;
  manages: (project: Project | undefined) => boolean;
  works: (task: Task) => boolean;
  /** Projects I may add tasks to. */
  managed: Project[];
  atLeast: (role: Role) => boolean;
  act: TaskActions;
}

export function buildSpace(ws: WorkspaceDetail, projects: Project[], tasks: Task[], act: TaskActions): Space {
  const people = new Map(ws.people.map((p) => [p.id, p]));
  const byId = new Map(projects.map((p) => [p.id, p]));
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const grouped = new Map<string, Task[]>();
  for (const t of tasks) { const l = grouped.get(t.projectId); if (l) l.push(t); else grouped.set(t.projectId, [t]); }
  const me = people.get(ws.me.id) ?? { ...ws.me, role: ws.role, jobTitle: '', color: '#2733E6' };
  const manages = (p: Project | undefined) => !!p && managesProject(ws.role, p.leadId === me.id);
  return {
    id: ws.id, name: ws.name, plan: ws.plan, isDemo: ws.isDemo, role: ws.role, me, people: ws.people, projects, tasks, act, manages,
    person: (id) => (id ? people.get(id) : undefined),
    project: (id) => (id ? byId.get(id) : undefined),
    task: (id) => (id ? taskById.get(id) : undefined),
    tasksOf: (id) => grouped.get(id) ?? [],
    can: (what) => can(ws.role, what),
    works: (t) => worksOnTask(ws.role, byId.get(t.projectId)?.leadId === me.id, t.assigneeId === me.id),
    managed: projects.filter(manages),
    atLeast: (role) => rank(ws.role) >= rank(role),
  };
}

const SpaceContext = createContext<Space | null>(null);
export const SpaceProvider = ({ value, children }: { value: Space; children: ReactNode }) => <SpaceContext.Provider value={value}>{children}</SpaceContext.Provider>;
export const useSpace = () => useContext(SpaceContext)!;
export const nameOf = (space: Space, id: string | null | undefined) => (id ? (space.person(id)?.name ?? 'Former member') : 'Nobody');
export const projectHref = (p: Pick<Project, 'key'>, view = 'board') => `/app/projects/${p.key}/${view}`;
