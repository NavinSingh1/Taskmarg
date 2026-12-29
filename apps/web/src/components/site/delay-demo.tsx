'use client';
import { useEffect, useRef, useState } from 'react';
import { plural } from '@/lib/dates';
import { useCalm } from '@/hooks/screen';
import { calm } from '@/lib/motion';

const DAYS = 36;
/** name, planned start, planned end, real end */
const STEPS: [string, number, number, number][] = [['Brief', 0, 4, 4], ['Wireframes', 3, 9, 9], ['Page copy', 6, 13, 17], ['Visual design', 9, 17, 17], ['Build', 17, 25, 28], ['Testing', 25, 28, 31], ['Launch', 29, 31, 34]];
const at = (day: number) => (day / DAYS) * 100;

/** A sample project that plays through 36 days, so visitors can see where the delay starts. */
export function DelayDemo({ playing, onPlaying }: { playing: boolean; onPlaying: (on: boolean) => void }) {
  const [day, setDay] = useState(15);
  const clock = useRef(15);
  const box = useRef<HTMLDivElement>(null);
  const still = useCalm();
  useEffect(() => {
    if (!playing || calm()) return;
    let last = performance.now();
    let hold = 0;
    let frame = requestAnimationFrame(function step(t) {
      frame = requestAnimationFrame(step);
      const dt = Math.min(60, t - last);
      if (dt < 30) return;
      last = t;
      const b = box.current?.getBoundingClientRect();
      if (!b) return; // the page was left before this frame ran
      if (document.hidden || b.top > innerHeight + 200 || b.bottom < -200) return;
      if (clock.current >= DAYS && (hold += dt) < 1800) return; // rest on the last day before starting over
      clock.current = clock.current >= DAYS ? 0 : Math.min(DAYS, clock.current + (dt / 1000) * 3.2);
      hold = 0;
      setDay(clock.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const now = Math.floor(day);
  const late = STEPS.filter(([, , end, real]) => day > end && day < real).map(([n]) => n);
  const done = STEPS.filter(([, , , real]) => day >= real).length;
  const busy = STEPS.filter(([, start, , real]) => day >= start && day < real).length;
  const names = late.map((n, i) => (i ? n.toLowerCase() : n)).join(' and ');
  return (
    <div className="demo" ref={box}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="say" style={{ flex: 1 }}><b>Day {now}: {late.length ? `${names} ${late.length > 1 ? 'are' : 'is'} late` : done === STEPS.length ? 'launched' : 'nothing is late'}</b><span>{done} done, {busy} under way</span></div>
        {!still && <button className="btn light" onClick={() => onPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>}
      </div>
      <div className="dg">
        {STEPS.map(([name, start, end, real]) => {
          const seen = Math.max(start, Math.min(day, real));
          const over = seen > end;
          const label = day >= real ? (real > end ? `Done ${plural(real - end, 'day')} late` : 'Done') : over ? `${plural(Math.max(1, now - end), 'day')} late` : day >= start ? 'Under way' : '';
          const right = Math.max(end, seen);
          return (
            <div className="dl" key={name}>
              <span>{name}</span>
              <div>
                <u style={{ left: `${at(start)}%`, width: `${at(end - start)}%` }} /><i style={{ left: `${at(start)}%`, width: `${at(Math.min(seen, end) - start)}%` }} />
                {over && <s style={{ left: `${at(end)}%`, width: `${at(seen - end)}%` }} />}
                <em className={over ? 'lt' : ''} style={right > 26 ? { right: `calc(${100 - at(start)}% + 9px)` } : { left: `calc(${at(right)}% + 9px)` }}>{label}</em>
              </div>
            </div>
          );
        })}
        <div style={{ position: 'absolute', inset: '0 0 0 var(--n)', pointerEvents: 'none' }}><div className="dline" style={{ left: `${at(day)}%` }} /></div>
        <div className="drange"><input type="range" min="0" max={DAYS} step="any" value={day} aria-label="Day of the project" aria-valuetext={`Day ${now}`} onChange={(e) => { onPlaying(false); clock.current = Number(e.target.value); setDay(clock.current); }} /></div>
      </div>
    </div>
  );
}
