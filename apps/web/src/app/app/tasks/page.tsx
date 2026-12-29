'use client';
import { useSpace } from '@/hooks/space';
import { useTitle } from '@/hooks/title';
import { fromToday } from '@/lib/dates';
import { byDue, isDone, isLate } from '@/lib/tasks';
import { Empty, PageHead } from '@/components/ui/bits';
import { Flip } from '@/components/ui/flip';
import { TaskRow } from '@/components/project/rows';

export default function MyTasksPage() {
  useTitle('My Tasks');
  const { tasks, me } = useSpace();
  const mine = tasks.filter((t) => t.assigneeId === me.id);
  const open = mine.filter((t) => !isDone(t)).sort(byDue);
  const groups = [
    { name: 'Late', list: open.filter(isLate) },
    { name: 'Today', list: open.filter((t) => fromToday(t.due) === 0) },
    { name: 'Next 7 days', list: open.filter((t) => fromToday(t.due) > 0 && fromToday(t.due) <= 7) },
    { name: 'Later', list: open.filter((t) => fromToday(t.due) > 7) },
    { name: 'Finished', list: mine.filter(isDone).sort((a, b) => (b.completedOn ?? '').localeCompare(a.completedOn ?? '')).slice(0, 50) },
  ].filter((g) => g.list.length);
  return (
    <>
      <PageHead title="My Tasks">Everything assigned to you, in every project.</PageHead>
      <Flip className="panel">
        {groups.map((g) => <div key={g.name}><h2 className={`sub ${g.name === 'Late' ? 'late' : ''}`} style={{ fontSize: 15.5, letterSpacing: 0 }}>{g.name} <span className="muted num" style={{ fontWeight: 400 }}>{g.list.length}</span></h2>{g.list.map((t) => <TaskRow key={t.id} task={t} />)}</div>)}
        {!groups.length && <Empty title="Nothing is assigned to you yet">Tasks show up here as soon as someone assigns them to you.</Empty>}
      </Flip>
    </>
  );
}
