'use client';
import Link from 'next/link';
import { projectHref, useSpace } from '@/hooks/space';
import { useTitle } from '@/hooks/title';
import { short } from '@/lib/dates';
import type { Project } from '@/lib/types';
import { Empty, KeyBox, PaceText, PageHead } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { useNewProject } from '@/components/app/dialogs';
import { PaceBar, TeamStack, useProjectPace } from '@/components/project/rows';

function Row({ project }: { project: Project }) {
  const p = useProjectPace(project);
  return (
    <Link className="prow" href={projectHref(project)}>
      <KeyBox project={project} />
      <span style={{ minWidth: 0 }}><b className="row" style={{ fontWeight: 650 }}>{project.name}{project.isPrivate && <Icon name="lock" />}</b><span className="small muted">{p.done} of {p.total} tasks done</span></span>
      <PaceBar project={project} value={p} /><span className="small"><PaceText pace={p} /></span><span className="small muted">{p.total ? `Ends ${short(p.end)}` : ''}</span><TeamStack project={project} />
    </Link>
  );
}
export default function ProjectsPage() {
  useTitle('Projects');
  const { projects, can } = useSpace();
  const newProject = useNewProject();
  const add = can('projects.create') && <button className="btn main" onClick={newProject}><Icon name="plus" />New project</button>;
  return (
    <>
      <PageHead title="Projects" actions={projects.length > 0 && add}>The bar shows finished work. The tick shows where it should be today.</PageHead>
      <section className="panel">{projects.map((p) => <Row key={p.id} project={p} />)}{!projects.length && <Empty title="No projects yet">{add || 'You will see projects here once someone adds you to one.'}</Empty>}</section>
    </>
  );
}
