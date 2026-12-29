'use client';
import { useRef } from 'react';
import { useSpace } from '@/hooks/space';
import { Avatar, vars } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { useLoop } from './loop';
import { Sample } from './sections';

const time = (h: number, m: number) => h * 60 + m;
const FROM = time(8, 30);
const TO = time(18, 0);
const STEP = 15;
/** One frame per quarter of an hour, then a rest on the finished day before it plays again. */
const FRAMES = (TO - FROM) / STEP + 8;
/** Who, clock-in, clock-out, end-of-day report. */
const DAY: [string, number, number, string][] = [
  ['maya', time(8, 52), time(16, 48), 'Pricing page design is ready for review.'],
  ['daniel', time(9, 4), time(17, 12), 'Finished the sign-up form. Redirects are next.'],
  ['lena', time(9, 21), time(17, 26), 'Sent the launch email draft to Asha.'],
  ['ravi', time(9, 38), time(17, 45), 'Offline sync works. Two small bugs left.'],
];
const HOURS = [9, 11, 13, 15, 17];
const two = (n: number) => String(n).padStart(2, '0');
const clock = (t: number) => `${two(Math.floor(t / 60))}:${two(t % 60)}`;
const total = (t: number) => `${Math.floor(t / 60)}h ${two(t % 60)}m`;
const at = (t: number) => `${((t - FROM) / (TO - FROM)) * 100}%`;

/** A working day of the sample company: people clock in, their hours fill up, and each report arrives when they clock out. */
function DayPicture({ playing }: { playing: boolean }) {
  const { person } = useSpace();
  const box = useRef<HTMLDivElement>(null);
  const now = Math.min(TO, FROM + useLoop(box, FRAMES, 330, playing) * STEP);
  const working = DAY.filter(([, start, end]) => now >= start && now < end).length;
  const done = DAY.filter(([, , end]) => now >= end).length;
  return (
    <div ref={box} className="att0">
      <div className="row atthead"><Icon name="clock" /><b className="num">{clock(now)}</b><span className="muted push">{working} working, {done} clocked out</span></div>
      <div className="atthours small muted num">{HOURS.map((h) => <span key={h} style={{ left: at(time(h, 0)) }}>{two(h)}:00</span>)}</div>
      {DAY.map(([who, start, end, report]) => {
        const p = person(who)!;
        const seen = Math.min(now, end);
        const isIn = now >= start;
        const isOut = now >= end;
        return (
          <div className={`attrow ${isIn ? 'here' : ''}`} key={who} style={vars({ '--c': p.color })}>
            <div className="row attwho"><Avatar person={p} /><div><b>{p.name}</b><span className="small muted">{isOut ? 'Clocked out' : isIn ? 'Working' : 'Not in yet'}</span></div></div>
            <div className="attday">
              <div className="atttrack"><i className={isIn && !isOut ? 'on' : ''} style={{ left: at(start), width: isIn ? `${((seen - start) / (TO - FROM)) * 100}%` : 0 }} /></div>
              <p className="small">{isOut ? <span className="tourin" key="out"><b className="num">{clock(start)} to {clock(end)}</b> {report}</span> : isIn ? <span className="tourin muted num" key="in">Clocked in at {clock(start)}</span> : null}</p>
            </div>
            <b className="num atttotal">{isIn ? total(seen - start) : ''}</b>
          </div>
        );
      })}
    </div>
  );
}

export function AttendanceSection({ playing }: { playing: boolean }) {
  return (
    <section className="sec" id="attendance">
      <h2>See the working day as it happens</h2><p className="intro">Everyone clocks in and out with one click. A short report at the end of the day shows what got done, beside the hours it took.</p>
      <div className="stage attstage" inert aria-hidden="true"><div><Sample><DayPicture playing={playing} /></Sample></div></div>
    </section>
  );
}
