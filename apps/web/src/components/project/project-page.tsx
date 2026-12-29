'use client';
import { STATUS_LABEL, planHas } from '@trestle/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { projectHref, useSpace } from '@/hooks/space';
import { useTitle } from '@/hooks/title';
import { short } from '@/lib/dates';
import { applyFilter, byDue, hasFilter, isDone, pace } from '@/lib/tasks';
import type { Project } from '@/lib/types';
import { KeyBox, Locked, projectVars, vars } from '@/components/ui/bits';
import { Flip } from '@/components/ui/flip';
import { Icon } from '@/components/ui/icon';
import { UpgradeNote } from '@/components/app/upgrade';
import { Board } from './board';
import { Calendar } from './calendar';
import { ProjectFiles } from './files';
import { FilterBar, useFilter } from './filters';
import { TaskList } from './list';
import { NoTasks } from './no-tasks';
import { Overview } from './overview';
import { TeamStack } from './rows';
import { Timeline } from './timeline';

const VIEWS = { overview: 'Overview', board: 'Board', list: 'List', calendar: 'Calendar', timeline: 'Timeline', files: 'Files' } as const;
type View = keyof typeof VIEWS;

/** Coloured header with one stop per task. */
function Banner({ project }: { project: Project }) {
  const { tasksOf, act } = useSpace();
  const tasks = [...tasksOf(project.id)].sort((a, b) => Number(isDone(b)) - Number(isDone(a)) || byDue(a, b));
  const p = pace(tasks);
  const skin = projectVars(project);
  return (
    <section className="banner" data-on={(skin as Record<string, string>)['--on']} style={skin}>
      <div className="row" style={{ gap: 14 }}><KeyBox project={project} /><h1 style={{ minWidth: 0 }}>{project.name}</h1>{project.isPrivate && <span title="Private project"><Icon name="lock" /></span>}<span className="push hidem"><TeamStack project={project} /></span></div>
      <Flip>
        <div className="bl">
          <b style={{ width: `${p.donePercent}%` }} />
          {tasks.length <= 60 && tasks.map((t, i) => { const label = `${t.title}, ${STATUS_LABEL[t.status].toLowerCase()}`; return <button key={t.id} className={isDone(t) ? 'on' : ''} style={vars({ '--i': i }, { left: `${((i + 1) / p.total) * 100}%` })} data-tip={label} aria-label={label} onClick={() => act.open(t.id)} />; })}
          <i className="flag" style={{ left: `${p.expectedPercent}%` }} /><i className="now0" data-flip={`now${project.id}`} style={{ left: `${p.donePercent}%` }} />
        </div>
      </Flip>
      <div className="foot0"><span>{p.done} of {p.total} tasks done</span><span>{p.text}</span>{p.total > 0 && <span>Ends {short(p.end)}</span>}</div>
    </section>
  );
}

export function ProjectPage({ projectKey, view }: { projectKey: string; view: string }) {
  const space = useSpace();
  const project = space.projects.find((p) => p.key === projectKey);
  const { filter } = useFilter();
  const params = useSearchParams();
  const tabs = useRef<HTMLElement>(null);
  useTitle(project?.name ?? 'Project');
  useEffect(() => { const n = tabs.current; const on = n?.querySelector<HTMLElement>('[aria-current]'); if (n && on) n.scrollLeft = on.offsetLeft - 40; }, [view]);

  if (!project || !(view in VIEWS)) return <Locked title="This page is not available"><span>The project was deleted, or you are not part of it. Ask its lead or a manager to add you.</span><Link className="btn main" href="/app/projects">See my projects</Link></Locked>;
  const kept = new URLSearchParams(params);
  kept.delete('task');
  const query = kept.size ? `?${kept}` : '';
  const tasks = applyFilter(space.tasksOf(project.id), filter);
  const none = <NoTasks project={project} filtered={hasFilter(filter)} />;
  const current = view as View;
  const body = {
    overview: () => <Overview project={project} />,
    board: () => <Board project={project} tasks={tasks} />,
    list: () => <TaskList project={project} filter={filter} />,
    calendar: () => <Calendar tasks={tasks} />,
    timeline: () => (!planHas(space.plan, 'insights') ? <UpgradeNote what="The timeline" /> : tasks.length ? <Timeline tasks={[...tasks].sort((a, b) => Number(a.code.split('-')[1]) - Number(b.code.split('-')[1]))} /> : none),
    files: () => <ProjectFiles project={project} />,
  }[current];
  return (
    <>
      <Banner project={project} />
      <nav className="tabs" aria-label="Project views" ref={tabs}>{(Object.keys(VIEWS) as View[]).map((v) => <Link key={v} href={projectHref(project, v) + query} scroll={false} aria-current={v === current ? 'page' : undefined}>{VIEWS[v]}</Link>)}</nav>
      <div>
        {!['overview', 'files'].includes(current) && <FilterBar />}
        {body()}
      </div>
    </>
  );
}
