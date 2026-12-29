'use client';
import { mayLead } from '@trestle/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { keys } from '@/hooks/queries';
import { nameOf, useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import { plural, short } from '@/lib/dates';
import { byDue, isDone, isLate, pace } from '@/lib/tasks';
import type { Project } from '@/lib/types';
import { EditProject, ImportTasks } from '@/components/app/dialogs';
import { Avatar, Empty } from '@/components/ui/bits';
import { Flip } from '@/components/ui/flip';
import { Icon } from '@/components/ui/icon';
import { Confirm, useUi } from '@/components/ui/overlay';
import { TaskRow } from './rows';

export function Overview({ project }: { project: Project }) {
  const space = useSpace();
  const client = useQueryClient();
  const router = useRouter();
  const { modal, toast, fail } = useUi();
  const tasks = space.tasksOf(project.id);
  const p = pace(tasks);
  const late = tasks.filter(isLate).sort(byDue);
  const soon = tasks.filter((t) => !isDone(t) && !isLate(t)).sort(byDue).slice(0, 5);
  const manages = space.manages(project);
  const path = `/workspaces/${space.id}/projects/${project.id}`;
  const run = async (send: Promise<unknown>, done: string) => { try { await send; await client.invalidateQueries({ queryKey: keys.ws(space.id) }); toast(done); } catch (e) { fail(e); } };
  const open = (id: string) => tasks.filter((t) => t.assigneeId === id && !isDone(t)).length;

  return (
    <div className="two">
      <div className="gap">
        <section className="panel pad gap">
          {project.about ? <p style={{ fontSize: 20, lineHeight: 1.4, fontWeight: 600, maxWidth: '58ch' }}>{project.about}</p> : <p className="muted">{manages ? 'Add a short description so everyone knows what this project is for.' : 'No description yet.'}</p>}
          <p className="muted">{p.total ? `${plural(p.done, 'task')} finished. By the plan, ${p.expected} should be finished by today.` : 'There are no tasks in this project yet.'}</p>
        </section>
        {late.length > 0 && <section className="panel"><header><h2 className="late">Late</h2></header><Flip>{late.map((t) => <TaskRow key={t.id} task={t} />)}</Flip></section>}
        <section className="panel"><header><h2>Coming up</h2></header><Flip>{soon.map((t) => <TaskRow key={t.id} task={t} />)}</Flip>{!soon.length && <Empty>Nothing is planned yet.</Empty>}</section>
      </div>
      <div className="gap">
        <section className="panel">
          <header><h2>Details</h2>{manages && <button className="link small push" onClick={() => modal(<EditProject space={space} project={project} />)}>Edit</button>}</header>
          <div className="pad props" style={{ gap: 13 }}>
            <label className="muted" htmlFor="p-lead">Lead</label>
            {space.can('projects.assignLead')
              ? <select className="in" id="p-lead" value={project.leadId ?? ''} onChange={(e) => run(api.patch(path, { leadId: e.target.value }), `${nameOf(space, e.target.value)} now leads this project`)}>{!project.leadId && <option value="">Nobody</option>}{space.people.filter((x) => mayLead(x.role)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              : <span className="row" id="p-lead"><Avatar person={space.person(project.leadId)} size="s" />{nameOf(space, project.leadId)}</span>}
            {p.total > 0 && <><span className="muted">Dates</span><span>{short(p.start)} to {short(p.end)}</span></>}
            <span className="muted">Who can see it</span><span>People on the project, managers, admins and founders</span>
            {manages && (
              <>
                <label className="muted" htmlFor="p-add">Add person</label>
                <select className="in" id="p-add" value="" onChange={(e) => run(api.post(`${path}/members`, { userId: e.target.value }), `${nameOf(space, e.target.value)} added to the project`)}><option value="">Choose</option>{space.people.filter((x) => !project.team.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              </>
            )}
          </div>
          {(manages || space.can('projects.delete')) && (
            <div className="line wrap" style={{ borderTop: '1px solid var(--line)' }}>
              {manages && <button className="btn" onClick={() => modal(<ImportTasks space={space} project={project} />)}><Icon name="file" />Import tasks</button>}
              {space.can('projects.delete') && (
                <button className="btn danger" onClick={() => modal(
                  <Confirm title={`Delete ${project.name}?`} action="Delete project" run={async () => { await api.delete(path); router.push('/app/projects'); await client.invalidateQueries({ queryKey: keys.ws(space.id) }); toast(`${project.name} deleted`); }}>
                    <p>This deletes the project, its {plural(p.total, 'task')}, files and chat for everyone. It cannot be undone.</p>
                  </Confirm>,
                )}><Icon name="trash" />Delete project</button>
              )}
            </div>
          )}
        </section>
        <section className="panel">
          <header><h2>People</h2></header>
          {project.team.map((id) => {
            const x = space.person(id);
            return x && (
              <div className="line" key={id}>
                <Avatar person={x} /><div><b style={{ fontWeight: 600 }}>{x.name}</b><br /><span className="small muted">{x.jobTitle}</span></div><span className="small muted">{plural(open(id), 'open task')}</span>
                {manages && id !== project.leadId && <button className="btn ghost icon" aria-label={`Remove ${x.name} from the project`} onClick={() => run(api.delete(`${path}/members/${id}`), `${x.name} removed from the project`)}><Icon name="x" /></button>}
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
