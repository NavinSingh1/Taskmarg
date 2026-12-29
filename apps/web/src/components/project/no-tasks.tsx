'use client';
import { useSpace } from '@/hooks/space';
import type { Project } from '@/lib/types';
import { useNewTask } from '@/components/app/dialogs';
import { useFilter } from './filters';

export function NoTasks({ project, filtered }: { project: Project; filtered: boolean }) {
  const { manages } = useSpace();
  const newTask = useNewTask();
  const { clear } = useFilter();
  return (
    <div className="panel empty">
      <b>{filtered ? 'No tasks match' : 'No tasks yet'}</b>
      {filtered ? <button className="btn" onClick={clear}>Clear filters</button> : manages(project) ? <button className="btn main" onClick={() => newTask({ projectId: project.id })}>Add the first task</button> : <span>The project lead adds tasks here.</span>}
    </div>
  );
}
