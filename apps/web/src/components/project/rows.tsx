'use client';
import { useSpace } from '@/hooks/space';
import { type Pace, isDone, pace } from '@/lib/tasks';
import type { Project, Task } from '@/lib/types';
import { Avatar, DueText, KeyBox, ProgressLine } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';

export function CheckButton({ task }: { task: Task }) {
  const { works, act } = useSpace();
  return <button className="check" role="checkbox" aria-checked={isDone(task)} aria-label={`Finish ${task.title}`} disabled={!works(task)} onClick={() => act.toggle(task)}><Icon name="check" /></button>;
}
export function TaskRow({ task }: { task: Task }) {
  const { project, act } = useSpace();
  const p = project(task.projectId);
  return (
    <div className={`trow ${isDone(task) ? 'done arrive' : ''}`} data-flip={task.id}>
      <CheckButton task={task} />
      <button className="name trunc" onClick={() => act.open(task.id)}>{task.title}</button>
      <span className="row small muted hidem">{p && <><KeyBox project={p} small />{p.name}</>}</span>
      <span className="small num" style={{ minWidth: 76, textAlign: 'right' }}><DueText task={task} /></span>
    </div>
  );
}
export const PaceBar = ({ project, value }: { project: Project; value: Pace }) => <ProgressLine total={value.total} done={value.done} expected={value.expected} color={project.color} />;
export function useProjectPace(project: Project) { return pace(useSpace().tasksOf(project.id)); }
export function TeamStack({ project }: { project: Project }) {
  const { person } = useSpace();
  const team = project.team.map(person).filter((p) => p !== undefined);
  return <span className="stack" title={team.map((p) => p.name).join(', ')}>{team.slice(0, 4).map((p) => <Avatar key={p.id} person={p} size="s" />)}</span>;
}
