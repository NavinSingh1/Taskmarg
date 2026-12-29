'use client';
import { useState } from 'react';
import { useSpace } from '@/hooks/space';
import { addDays, dayOfMonth, daysBetween, monthYear, today, weekday } from '@/lib/dates';
import { byDue, isDone, isLate } from '@/lib/tasks';
import type { Task } from '@/lib/types';
import { Empty, projectVars } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { TaskRow } from './rows';

const firstOf = (day: string, months: number) => {
  const [y, m] = day.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + months, 1, 12)).toISOString().slice(0, 10);
};

export function Calendar({ tasks }: { tasks: Task[] }) {
  const { project, act } = useSpace();
  const [shift, setShift] = useState(0);
  const first = firstOf(today(), shift);
  const length = daysBetween(first, firstOf(first, 1));
  const lead = (weekday(first) + 6) % 7; // weeks start on Monday
  const start = addDays(first, -lead);
  const month = first.slice(0, 7);
  const due = tasks.filter((t) => t.due.startsWith(month)).sort(byDue);
  return (
    <>
      <div className="row" style={{ marginBottom: 14 }}>
        <h2 style={{ fontSize: 19, minWidth: 160 }} aria-live="polite">{monthYear(first)}</h2>
        <button className="btn icon push" onClick={() => setShift(shift - 1)} aria-label="Previous month"><Icon name="left" /></button>
        <button className="btn" onClick={() => setShift(0)}>Today</button>
        <button className="btn icon" onClick={() => setShift(shift + 1)} aria-label="Next month"><Icon name="right" /></button>
      </div>
      <div className="panel cal" style={{ overflow: 'hidden' }}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div className="dow" key={d}>{d}</div>)}
        {Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => {
          const day = addDays(start, i);
          const list = tasks.filter((t) => t.due === day);
          return (
            <div key={day} className={`day ${day.startsWith(month) ? '' : 'out'} ${day === today() ? 'now' : ''}`}>
              <b>{dayOfMonth(day)}</b>
              {list.slice(0, 3).map((t) => { const p = project(t.projectId); return <button key={t.id} style={p && projectVars(p)} className={`ev trunc ${isLate(t) ? 'lt' : ''} ${isDone(t) ? 'dn' : ''}`} title={t.title} onClick={() => act.open(t.id)}>{t.title}</button>; })}
              {list.length > 3 && <span className="small muted">{list.length - 3} more</span>}
            </div>
          );
        })}
      </div>
      <section className="panel" style={{ marginTop: 18 }}><header><h2>Due this month</h2></header>{due.length ? due.map((t) => <TaskRow key={t.id} task={t} />) : <Empty>Nothing is due this month.</Empty>}</section>
    </>
  );
}
