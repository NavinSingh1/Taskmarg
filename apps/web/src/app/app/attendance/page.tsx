'use client';
import { seesAllAttendance, seesTeamAttendance } from '@trestle/shared';
import { useState } from 'react';
import { useAttendance } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { useTitle } from '@/hooks/title';
import { clock, dayOf, long, nearby, short, today, worked } from '@/lib/dates';
import type { Attendance } from '@/lib/types';
import { ClockButton, CorrectTimes, useNow } from '@/components/app/clock';
import { Avatar, Empty, PageHead, Problem, Skeleton, vars } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { useUi } from '@/components/ui/overlay';

function Entry({ entry, now }: { entry: Attendance; now: number }) {
  const space = useSpace();
  const { person } = space;
  const { modal } = useUi();
  const { clockIn, clockOut, day, report, user } = entry;
  // Someone who works past midnight, or forgot to clock out, sees the date beside the time.
  const until = clockOut && (dayOf(clockOut) === dayOf(clockIn) ? clock(clockOut) : `${clock(clockOut)}, ${short(dayOf(clockOut))}`);
  return (
    <article className="shift" aria-label={`${user.name}, ${long(day)}`}>
      <div className="row who"><Avatar person={person(user.id) ?? user} /><div style={{ minWidth: 0 }}><b className="trunc" style={{ display: 'block' }}>{user.name}</b><span className="small muted">{nearby(day)}</span>{space.can('attendance.manage') && <><br /><button className="link small" aria-label={`Edit times for ${user.name}, ${long(day)}`} onClick={() => modal(<CorrectTimes space={space} entry={entry} />)}>Edit times</button></>}</div></div>
      <dl>
        <div><dt>Clock in</dt><dd className="num">{clock(clockIn)}</dd></div>
        <div><dt>Clock out</dt><dd className="num">{until ?? <span className="tag" style={vars({ '--c': '#00835B' })}>Working</span>}</dd></div>
        <div><dt>Total time</dt><dd className="num">{worked(clockIn, clockOut ?? now)}</dd></div>
      </dl>
      <div className="eod"><span className="small muted">EOD report</span><p className={report ? '' : 'muted'}>{report || (clockOut ? 'No report' : 'Comes in when they clock out')}</p></div>
    </article>
  );
}

export default function AttendancePage() {
  useTitle('Attendance');
  const { id, role, people } = useSpace();
  const [day, setDay] = useState('');
  const [userId, setUserId] = useState('');
  const [page, setPage] = useState(1);
  const now = useNow();
  const { data, error, refetch } = useAttendance(id, { day, userId, page });
  const team = seesTeamAttendance(role);
  const filtered = !!(day || userId);
  return (
    <>
      <PageHead title="Attendance" actions={<ClockButton className="phoneonly" />}>{seesAllAttendance(role) ? 'When everyone clocked in and out, how long they worked, and their EOD reports.' : team ? 'Your working days and EOD reports, and those of people in projects you lead.' : 'Your working days and EOD reports.'}</PageHead>
      <div className="row wrap" style={{ marginBottom: 16 }}>
        {team && <select className="in auto" aria-label="Person" value={userId} onChange={(e) => { setUserId(e.target.value); setPage(1); }}><option value="">Everyone</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
        <input className="in auto" type="date" aria-label="Day" max={today()} value={day} onChange={(e) => { setDay(e.target.value); setPage(1); }} />
        {filtered && <button className="btn ghost" onClick={() => { setDay(''); setUserId(''); setPage(1); }}>Clear</button>}
      </div>
      {error ? <Problem error={error} retry={refetch} /> : !data ? <Skeleton /> : (
        <section className="panel" aria-label="Working days">
          {data.items.map((e) => <Entry key={e.id} entry={e} now={now} />)}
          {!data.items.length && (filtered ? <Empty title="Nothing found">Nobody clocked in for this choice.</Empty> : <Empty title="No working days yet">Clock in to start the first one.</Empty>)}
          {data.pages > 1 && <div className="pages small"><button className="btn icon push" aria-label="Newer" disabled={page === 1} onClick={() => setPage(page - 1)}><Icon name="left" /></button><span className="num">Page {data.page} of {data.pages}</span><button className="btn icon" aria-label="Older" disabled={page >= data.pages} onClick={() => setPage(page + 1)}><Icon name="right" /></button></div>}
        </section>
      )}
    </>
  );
}
