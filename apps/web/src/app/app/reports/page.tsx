'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useReports } from '@/hooks/queries';
import { nameOf, projectHref, useSpace } from '@/hooks/space';
import { useTitle } from '@/hooks/title';
import { short } from '@/lib/dates';
import { isLate, pace } from '@/lib/tasks';
import { FinishChart } from '@/components/app/finish-chart';
import { Gate } from '@/components/app/gate';
import { Avatar, Empty, PaceText, PageHead, Skeleton } from '@/components/ui/bits';
import { PaceBar } from '@/components/project/rows';

function Reports() {
  const space = useSpace();
  const { data, error, refetch } = useReports(space.id);
  const [table, setTable] = useState(false);
  const top = Math.max(1, ...(data?.people.map((p) => p.open) ?? []));
  const gap = data ? data.expected - data.finished : 0;
  return (
    <>
      <PageHead title="Reports" actions={data && <a className="btn" href={`/api/v1/workspaces/${space.id}/export.csv`} download="tasks.csv">Download CSV</a>}>
        {data && <>{data.finished} of {data.total} tasks are finished {space.atLeast('MANAGER') ? 'across all projects' : 'in your projects'}. {gap > 0 ? `That is ${gap} fewer than planned by today.` : gap < 0 ? `That is ${-gap} more than planned by today.` : 'That matches the plan.'}</>}
      </PageHead>
      <Gate error={error} retry={refetch} what="Reports">
        {!data ? <Skeleton rows={9} /> : (
          <div className="gap">
            <section className="panel">
              <header><h2>Finished work against plan</h2><button className="link small push" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button></header>
              <div className="pad">
                {table ? <table><thead><tr><th>Week ending</th><th>Planned</th><th>Finished</th></tr></thead><tbody>{data.weeks.map((w) => <tr key={w.day}><td>{short(w.day)}</td><td className="num">{w.planned}</td><td className="num">{w.finished ?? 'Not yet'}</td></tr>)}</tbody></table> : <FinishChart report={data} />}
              </div>
            </section>
            <div className="two">
              <section className="panel">
                <header><h2>Projects</h2></header>
                {space.projects.length ? (
                  <div className="scroll">
                    <table>
                      <thead><tr><th>Project</th><th style={{ width: '34%' }}>Progress</th><th>Status</th><th className="hidem">Late</th><th className="hidem">Ends</th></tr></thead>
                      <tbody>{space.projects.map((p) => { const tasks = space.tasksOf(p.id); const v = pace(tasks); return <tr key={p.id}><td><Link className="link" style={{ color: 'inherit' }} href={projectHref(p, 'overview')}>{p.name}</Link></td><td><PaceBar project={p} value={v} /></td><td style={{ whiteSpace: 'nowrap' }}><PaceText pace={v} /></td><td className="num hidem">{tasks.filter(isLate).length}</td><td className="hidem" style={{ whiteSpace: 'nowrap' }}>{v.total ? short(v.end) : ''}</td></tr>; })}</tbody>
                    </table>
                  </div>
                ) : <Empty>There are no projects to report on yet.</Empty>}
              </section>
              <section className="panel">
                <header><h2>Open tasks by person</h2></header>
                <div className="pad">
                  <div className="legend" style={{ marginBottom: 9 }}><span><i style={{ height: 11, width: 11, background: 'var(--late)' }} />Late</span><span><i style={{ height: 11, width: 11 }} />On time</span></div>
                  {data.people.map((p) => { const name = nameOf(space, p.userId); return (
                    <div className="hb" key={p.userId} data-tip={`${name}: ${p.open} open, ${p.late} late`}>
                      <Avatar person={space.person(p.userId)} /><span className="trunc">{name}</span>
                      <div>{p.late > 0 && <i style={{ width: `${(p.late / top) * 100}%`, background: 'var(--late)', borderRadius: p.open > p.late ? 0 : undefined }} />}{p.open > p.late && <i style={{ width: `${((p.open - p.late) / top) * 100}%` }} />}</div><b className="num">{p.open}</b>
                    </div>
                  ); })}
                  {!data.people.length && <p className="muted">Nobody has open tasks.</p>}
                </div>
              </section>
            </div>
          </div>
        )}
      </Gate>
    </>
  );
}
export default function ReportsPage() {
  useTitle('Reports');
  return <Gate needs="reports" what="Reports"><Reports /></Gate>;
}
