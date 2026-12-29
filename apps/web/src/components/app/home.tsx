'use client';
import Link from 'next/link';
import { projectHref, useSpace, nameOf } from '@/hooks/space';
import { useSmallScreen } from '@/hooks/screen';
import { addDays, ago, daysBetween, fromToday, plural, short, today, weekday } from '@/lib/dates';
import { byDue, daysLate, isDone, isLate, pace } from '@/lib/tasks';
import type { Activity, Project } from '@/lib/types';
import type { ReactNode } from 'react';
import { Avatar, Empty, KeyBox, PaceText, PageHead, projectVars, vars } from '@/components/ui/bits';
import { Flip } from '@/components/ui/flip';
import { TaskRow } from '@/components/project/rows';
import { useNewProject } from './dialogs';

/** One project on the shared time axis. The marker waits just before the first unfinished task; the dashes are the delay. */
function NetworkRow({ project, at, from, to, small }: { project: Project; at: (day: string) => number; from: string; to: string; small: boolean }) {
  const { tasksOf, act } = useSpace();
  const tasks = [...tasksOf(project.id)].sort(byDue);
  const p = pace(tasks);
  const now = at(today());
  const gap = small ? 6 : 2.3;
  let previous = -9;
  const stops = tasks.filter((t) => t.due >= from && t.due <= to).map((t) => { previous = Math.max(at(t.due), previous + gap); return { task: t, left: Math.min(previous, 100) }; });
  const next = tasks.find((t) => !isDone(t));
  const stop = stops.find((s) => s.task === next);
  const marker = !tasks.length ? at(from) : stop ? Math.max(1, stop.left - (small ? 8 : 3.6)) : next ? Math.max(1, at(next.due) - (small ? 6 : 2.6)) : at(p.end);
  const start = at(p.start);
  return (
    <div className="netrow" style={projectVars(project)}>
      <Link className="netname" href={projectHref(project)}><KeyBox project={project} /><span style={{ minWidth: 0 }}><b className="trunc">{project.name}</b><span className="small"><PaceText pace={p} /></span></span></Link>
      <div className="nt" style={vars({ '--now': `${now}%` })}>
        <i className="seg0" style={{ left: `${start}%`, width: `${at(p.end) - start}%` }} />
        <i className="seg1" style={{ left: `${start}%`, width: `${Math.max(0, marker - start)}%` }} />
        {p.late && marker < now && <i className="gap0" style={{ left: `${marker}%`, width: `${now - marker}%` }} />}
        {stops.map(({ task: t, left }, i) => {
          const state = isLate(t) ? `${plural(daysLate(t), 'day')} late` : isDone(t) ? 'done' : `due ${short(t.due)}`;
          return <button key={t.id} className={isDone(t) ? 'on' : isLate(t) ? 'lt' : ''} style={vars({ '--i': i }, { left: `${left}%` })} data-tip={`${t.title}, ${state}`} aria-label={`${t.title}, ${state}`} onClick={() => act.open(t.id)} />;
        })}
        <i className="now0" data-flip={`now${project.id}`} style={{ left: `${marker}%` }} />
      </div>
    </div>
  );
}

export function Network() {
  const { projects } = useSpace();
  const small = useSmallScreen();
  const from = addDays(today(), small ? -20 : -34);
  const to = addDays(today(), small ? 20 : 30);
  const span = daysBetween(from, to);
  const at = (day: string) => Math.min(100, Math.max(0, (daysBetween(from, day) / span) * 100));
  const mondays = Array.from({ length: span + 1 }, (_, i) => addDays(from, i)).filter((d) => weekday(d) === 1 && Math.abs(fromToday(d)) > 6);
  return (
    <Flip className="net">
      <div className="netrow axis" style={{ height: 34 }}><div className="nt" style={{ gridColumn: 2, height: 34 }}>{mondays.filter((_, i) => i % 2 === 0).map((d) => <span key={d} style={{ left: `${at(d)}%` }}>{short(d)}</span>)}</div></div>
      {projects.map((p) => <NetworkRow key={p.id} project={p} at={at} from={from} to={to} small={small} />)}
      <div style={{ position: 'absolute', inset: '0 26px 0 236px', pointerEvents: 'none' }} className="hidem"><div className="netday" style={{ left: `${at(today())}%` }}><span>Today</span></div></div>
    </Flip>
  );
}

export function ActivityRow({ item }: { item: Activity }) {
  const { person, act } = useSpace();
  return (
    <div className="act">
      <Avatar person={item.actor ? (person(item.actor.id) ?? item.actor) : { name: 'Former member' }} />
      <p><b>{item.actor?.name ?? 'Former member'}</b> {item.text} {item.task && <button className="link" onClick={() => act.open(item.task!.id)}>{item.task.title}</button>}<br /><span className="small muted">{ago(item.createdAt)}</span></p>
    </div>
  );
}

export function HomeView({ activity, actions }: { activity: Activity[] | undefined; actions?: ReactNode }) {
  const space = useSpace();
  const newProject = useNewProject();
  const { tasks, projects, me, act } = space;
  const mine = tasks.filter((t) => t.assigneeId === me.id && !isDone(t)).sort(byDue);
  const late = mine.filter(isLate).length;
  const dueToday = mine.filter((t) => fromToday(t.due) === 0).length;
  const behind = projects.filter((p) => pace(space.tasksOf(p.id)).late).length;
  const review = tasks.filter((t) => t.status === 'IN_REVIEW');
  const hour = new Date().getHours();
  return (
    <>
      <PageHead title={`Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}, ${me.name.split(' ')[0]}`} actions={actions}>
        You have {plural(mine.length, 'open task')}{late ? `, ${late} of them late` : ''}{dueToday ? ` and ${dueToday} due today` : ''}.{' '}
        {behind ? `${plural(behind, 'project')} ${behind === 1 ? 'is' : 'are'} running late.` : projects.length ? 'Every project is on time.' : ''}
      </PageHead>
      <section className="panel" style={{ marginBottom: 20 }}>
        <header><h2>All projects today</h2>{projects.length > 0 && <Link className="link push small" href="/app/projects">See all</Link>}</header>
        {projects.length ? <Network /> : <Empty title="No projects yet">{space.can('projects.create') ? <button className="btn main" onClick={newProject}>Create the first project</button> : <span>You will see projects here once someone adds you to one.</span>}</Empty>}
      </section>
      <div className="two">
        <section className="panel">
          <header><h2>Next for you</h2><Link className="link push small" href="/app/tasks">See all</Link></header>
          <Flip>{mine.slice(0, 7).map((t) => <TaskRow key={t.id} task={t} />)}</Flip>
          {!mine.length && <Empty title="You are all caught up">Pick something from a project board.</Empty>}
        </section>
        <div className="gap">
          <section className="panel">
            <header><h2>Waiting for review</h2></header>
            {review.slice(0, 6).map((t) => { const p = space.project(t.projectId); return (
              <button key={t.id} className="line" style={{ width: '100%', paddingBlock: 11 }} onClick={() => act.open(t.id)}><Avatar person={space.person(t.assigneeId)} /><div><b className="trunc" style={{ display: 'block' }}>{t.title}</b><span className="small muted">{nameOf(space, t.assigneeId)}</span></div>{p && <KeyBox project={p} small />}</button>
            ); })}
            {!review.length && <Empty>Nothing needs a review.</Empty>}
          </section>
          <section className="panel"><header><h2>Recent activity</h2></header><div style={{ padding: '2px 0 12px' }}>{activity?.slice(0, 5).map((a) => <ActivityRow key={a.id} item={a} />)}{activity && !activity.length && <Empty>Changes to tasks will show up here.</Empty>}{!activity && <div className="pad"><span className="sk" style={{ height: 90 }} /></div>}</div></section>
        </div>
      </div>
    </>
  );
}
