'use client';
import { nameOf, useSpace } from '@/hooks/space';
import { useWorkload } from '@/hooks/queries';
import { useTitle } from '@/hooks/title';
import { fromToday, weekdayShort } from '@/lib/dates';
import { Avatar, PageHead, Skeleton, vars } from '@/components/ui/bits';
import { Gate } from '@/components/app/gate';

function Workload() {
  const space = useSpace();
  const { data, error, refetch } = useWorkload(space.id);
  const rows = data?.people.map((p) => ({ ...p, person: space.person(p.userId) })) ?? [];
  const busy = rows.filter((r) => r.days.some((d) => d.length > 2)).map((r) => nameOf(space, r.userId).split(' ')[0]);
  const names = busy.length > 1 ? `${busy.slice(0, -1).join(', ')} and ${busy.at(-1)}` : busy[0];
  return (
    <>
      <PageHead title="Workload">Open tasks per person for the next ten working days. {data && (names ? `${names} ${busy.length === 1 ? 'has' : 'have'} three or more on at least one day.` : 'Nobody has more than two at once.')}</PageHead>
      <Gate error={error} retry={refetch} what="Workload">
        {!data ? <Skeleton rows={8} /> : (
          <>
            <section className="panel scroll" style={{ padding: '12px 12px 14px 0' }} tabIndex={0} aria-label="Workload table">
              <table className="heat">
                <thead><tr><th><span className="sr">Person</span></th>{data.days.map((d) => <th key={d} style={{ textAlign: 'center', padding: '6px 3px', color: fromToday(d) === 0 ? 'var(--ink)' : undefined }}>{fromToday(d) === 0 ? 'Today' : weekdayShort(d)}</th>)}</tr></thead>
                <tbody>
                  {rows.map((r, n) => (
                    <tr key={r.userId}>
                      <td><span className="row"><Avatar person={r.person} /><span>{r.person?.name ?? 'Former member'}<br /><span className="small muted">{r.person?.jobTitle}</span></span></span></td>
                      {r.days.map((list, i) => <td key={i}><div className={`cell ${list.length > 2 ? 'over' : ''}`} style={vars({ '--i': i + n * 3 }, { background: list.length ? `rgba(var(--heat),${Math.min(0.12 + list.length * 0.13, 0.55)})` : 'var(--sunk)' })} data-tip={list.join(', ') || 'Free'}>{list.length || ''}<span className="sr">{list.join(', ') || 'Free'}</span></div></td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <p className="small muted" style={{ marginTop: 12 }}>Red means three or more tasks in one day. Late tasks count today.</p>
          </>
        )}
      </Gate>
    </>
  );
}
export default function WorkloadPage() {
  useTitle('Workload');
  return <Gate needs="workload" what="Workload"><Workload /></Gate>;
}
