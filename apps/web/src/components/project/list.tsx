'use client';
import { PRIORITY_LABEL } from '@trestle/shared';
import { useState } from 'react';
import { useTaskPage } from '@/hooks/queries';
import { nameOf, useSpace } from '@/hooks/space';
import { plural } from '@/lib/dates';
import { type Filter, hasFilter, isDone } from '@/lib/tasks';
import type { Project, Task } from '@/lib/types';
import { Avatar, DueText, PriorityBars, Problem, Skeleton, StatusText } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { CheckButton } from './rows';
import { NoTasks } from './no-tasks';

type Sort = 'number' | 'title' | 'status' | 'assignee' | 'priority' | 'due';
type SortState = { by: Sort; dir: 'asc' | 'desc' };

/** The table itself. The website shows it with sample tasks, the app with one page at a time from the server. */
export function TaskTable({ tasks, sort, onSort }: { tasks: Task[]; sort?: SortState; onSort?: (by: Sort) => void }) {
  const space = useSpace();
  const Head = ({ by, children }: { by: Sort; children: string }) =>
    onSort ? <button className="sortable" onClick={() => onSort(by)}>{children}<i aria-hidden="true">{sort?.by === by ? (sort.dir === 'asc' ? '▲' : '▼') : ''}</i></button> : <>{children}</>;
  const aria = (by: Sort) => (sort?.by === by ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined);
  return (
    <table>
      <thead>
        <tr>
          <th style={{ width: 44 }}><span className="sr">Finished</span></th>
          <th aria-sort={aria('title')}><Head by="title">Task</Head></th>
          <th className="hidem" aria-sort={aria('status')}><Head by="status">Status</Head></th>
          <th className="hidem" aria-sort={aria('assignee')}><Head by="assignee">Assignee</Head></th>
          <th className="hidem" aria-sort={aria('priority')}><Head by="priority">Priority</Head></th>
          <th aria-sort={aria('due')}><Head by="due">Due</Head></th>
        </tr>
      </thead>
      <tbody>
        {tasks.map((t) => (
          <tr key={t.id} className={`hit ${isDone(t) ? 'done' : ''}`}>
            <td><CheckButton task={t} /></td>
            <td><button className="name" onClick={() => space.act.open(t.id)}>{t.title}</button><div className="small muted">{t.code}</div></td>
            <td className="hidem"><StatusText status={t.status} /></td>
            <td className="hidem"><span className="row"><Avatar person={space.person(t.assigneeId)} size="s" />{nameOf(space, t.assigneeId)}</span></td>
            <td className="hidem"><span className="row"><PriorityBars priority={t.priority} />{PRIORITY_LABEL[t.priority]}</span></td>
            <td className="num" style={{ whiteSpace: 'nowrap' }}><DueText task={t} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function TaskList({ project, filter }: { project: Project; filter: Filter }) {
  const space = useSpace();
  const [sort, setSort] = useState<SortState>({ by: 'number', dir: 'asc' });
  const [at, setAt] = useState({ page: 1, filter: '' });
  const params = new URLSearchParams({ projectId: project.id, sort: sort.by, dir: sort.dir, pageSize: '25' });
  for (const [k, v] of Object.entries(filter)) if (v) params.set(k, String(v));
  const signature = JSON.stringify(filter);
  const page = at.filter === signature ? at.page : 1; // a new filter starts at the first page
  params.set('page', String(page));
  const { data, error, refetch, isPending } = useTaskPage(space.id, params.toString());

  if (isPending) return <Skeleton rows={8} />;
  if (error) return <Problem error={error} retry={refetch} />;
  if (!data.items.length) return <NoTasks project={project} filtered={hasFilter(filter)} />;
  const go = (n: number) => setAt({ page: n, filter: signature });
  return (
    <div className="panel">
      <div className="scroll"><TaskTable tasks={data.items.map((t) => space.task(t.id) ?? t)} sort={sort} onSort={(by) => { setSort((s) => ({ by, dir: s.by === by && s.dir === 'asc' ? 'desc' : 'asc' })); go(1); }} /></div>
      <div className="pages small">
        <span className="muted num">{plural(data.total, 'task')}</span>
        {data.pages > 1 && (
          <>
            <button className="btn icon push" aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)}><Icon name="left" /></button>
            <span className="num">Page {data.page} of {data.pages}</span>
            <button className="btn icon" aria-label="Next page" disabled={page >= data.pages} onClick={() => go(page + 1)}><Icon name="right" /></button>
          </>
        )}
      </div>
    </div>
  );
}
