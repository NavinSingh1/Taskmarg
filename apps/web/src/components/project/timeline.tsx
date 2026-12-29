'use client';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { useSpace } from '@/hooks/space';
import { useSmallScreen } from '@/hooks/screen';
import { addDays, dayOfMonth, daysBetween, isWeekend, monthName, plural, short, today, weekday } from '@/lib/dates';
import { daysLate, isDone, isLate } from '@/lib/tasks';
import type { Task } from '@/lib/types';
import { Avatar, projectVars } from '@/components/ui/bits';

const ROW = 48;
const ZOOMS = [[14, 'Months'], [24, 'Weeks'], [40, 'Days']] as const;

export function Timeline({ tasks }: { tasks: Task[] }) {
  const { person, project, manages, act } = useSpace();
  const small = useSmallScreen();
  const [scale, setScale] = useState<number>(24);
  const [moved, setMoved] = useState<{ id: string; days: number } | null>(null);
  const grab = useRef<{ id: string; x: number } | null>(null);
  const skipClick = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  const now = today();
  const first = addDays([now, ...tasks.map((t) => t.start)].sort()[0]!, -3);
  const span = daysBetween(first, [now, ...tasks.map((t) => t.due)].sort().at(-1)!) + 12;
  const width = span * scale;
  const height = tasks.length * ROW;
  const x = (day: string) => daysBetween(first, day) * scale;
  const todayX = x(now);
  useEffect(() => { box.current!.scrollLeft = Math.max(0, todayX - (innerWidth < 800 ? 90 : 330)); }, [todayX]);

  const days = Array.from({ length: span }, (_, i) => addDays(first, i));
  const down = (e: PointerEvent, t: Task) => {
    if (e.pointerType === 'touch' || e.button !== 0 || !manages(project(t.projectId))) return; // on touch the panel scrolls, and dates change inside the task
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { id: t.id, x: e.clientX };
  };
  const move = (e: PointerEvent) => { if (grab.current) setMoved({ id: grab.current.id, days: Math.round((e.clientX - grab.current.x) / scale) }); };
  const up = (t: Task) => {
    if (!grab.current) return;
    grab.current = null;
    const n = moved?.days ?? 0;
    setMoved(null);
    if (!n) return;
    skipClick.current = true;
    setTimeout(() => { skipClick.current = false; }, 60);
    act.reschedule(t, addDays(t.start, n), addDays(t.due, n));
  };

  return (
    <>
      <div className="gantt panel" ref={box}>
        <div className="gin" style={{ '--nw': `${small ? 132 : 250}px`, '--gw': `${width}px` } as React.CSSProperties}>
          <div className="gn gh"><b>Task</b></div>
          <div className="gh" style={{ position: 'sticky' }}>
            {days.map((d, i) => {
              const left = i * scale + 5;
              const month = (dayOfMonth(d) === 1 && left < width - 85) || (i === 0 && dayOfMonth(d) < 25);
              return (
                <span key={d} className="contents">
                  {month && <span style={{ left, top: 7, fontWeight: 650, color: 'var(--ink)' }}>{monthName(d)}</span>}
                  {(weekday(d) === 1 || scale > 30) && <span className="num" style={{ left, top: 28 }}>{scale > 30 ? dayOfMonth(d) : short(d)}</span>}
                </span>
              );
            })}
          </div>
          {tasks.map((t) => {
            const p = project(t.projectId);
            const n = moved?.id === t.id ? moved.days : 0;
            const left = x(t.start) + n * scale;
            const w = (daysBetween(t.start, t.due) + 1) * scale;
            const filled = isDone(t) ? 100 : t.stepsTotal ? (t.stepsDone / t.stepsTotal) * 100 : 0;
            return (
              <div key={t.id} className="contents">
                <div className="gn"><button className="trunc" style={{ flex: 1 }} onClick={() => act.open(t.id)}>{t.title}</button><Avatar person={person(t.assigneeId)} size="s" className="hidem" /></div>
                <div className="gr">
                  <button
                    className={`gbar ${isLate(t) ? 'lt' : ''}`} style={p && projectVars(p, { left, width: w, zIndex: 2 })} aria-label={`${t.title}, ${short(t.start)} to ${short(t.due)}`} data-bar={t.code}
                    onPointerDown={(e) => down(e, t)} onPointerMove={move} onPointerUp={() => up(t)} onPointerCancel={() => { grab.current = null; setMoved(null); }} onClick={() => { if (!skipClick.current) act.open(t.id); }}
                  ><i style={{ width: `${filled}%` }} /></button>
                  {!isDone(t) && <em className={`gl ${isLate(t) ? 'lt' : ''}`} style={{ left: left + w + 6 }}>{n ? short(addDays(t.due, n)) : isLate(t) ? `${plural(daysLate(t), 'day')} late` : short(t.due)}</em>}
                </div>
              </div>
            );
          })}
          <div className="gover" style={{ width, height }}>
            {days.map((d, i) => isWeekend(d) && <div key={d} className="gwe" style={{ left: i * scale, width: scale }} />)}
            <svg width={width} height={height} style={{ position: 'absolute', zIndex: 1 }} fill="none" stroke="var(--ink2)" strokeWidth="1.3" aria-hidden="true">
              <defs><marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" fill="var(--ink2)" stroke="none" /></marker></defs>
              {tasks.map((t, i) => {
                const j = t.dependsOnId ? tasks.findIndex((o) => o.id === t.dependsOnId) : -1;
                if (j < 0) return null;
                const from = x(addDays(tasks[j]!.due, 1));
                const to = x(t.start);
                const [y1, y2] = [j * ROW + 24, i * ROW + 24];
                const d = to >= from + 12 ? `M${from} ${y1}H${to - 8}V${y2}H${to - 1}` : `M${from} ${y1}h6V${y2 - (i > j ? 24 : -24)}H${to - 9}V${y2}H${to - 1}`;
                return <path key={t.id} markerEnd="url(#arrow)" d={d} />;
              })}
            </svg>
            <div className="gtoday" style={{ left: todayX + scale / 2 - 1.5 }} />
          </div>
        </div>
      </div>
      <div className="row wrap small muted" style={{ marginTop: 12 }}>
        <span>{small ? 'Open a task to change its dates.' : 'Drag a bar to move its dates.'} The vertical line is today.</span>
        <div className="seg push" role="group" aria-label="Zoom">{ZOOMS.map(([z, name]) => <button key={z} onClick={() => setScale(z)} aria-pressed={z === scale}>{name}</button>)}</div>
      </div>
    </>
  );
}
