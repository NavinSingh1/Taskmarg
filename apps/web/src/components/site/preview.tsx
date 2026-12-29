'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useInBrowser, useSmallScreen } from '@/hooks/screen';
import { SpaceProvider } from '@/hooks/space';
import { calm } from '@/lib/motion';
import { sampleSpace } from '@/lib/sample';
import { byDue, isDone } from '@/lib/tasks';
import type { Activity } from '@/lib/types';
import { Frame } from '@/components/app/frame';
import { HomeView, Network } from '@/components/app/home';
import { TaskRow } from '@/components/project/rows';
import { Icon } from '@/components/ui/icon';

const none = () => {};
const wait = (ms: number) => new Promise((f) => setTimeout(f, ms));

/** The app itself with the sample company, as a picture. A pointer finishes a few tasks in it, then starts over. */
export function Preview({ playing }: { playing: boolean }) {
  return <div className="win" inert aria-hidden="true">{useInBrowser() && <Picture playing={playing} />}</div>;
}

function Picture({ playing }: { playing: boolean }) {
  const small = useSmallScreen();
  const space = useMemo(sampleSpace, []);
  const [done, setDone] = useState<string[]>([]);
  const activity = useMemo<Activity[]>(() => ([['tom', 'commented on', 'WEB-6', 40], ['karan', 'moved to In review:', 'PAY-3', 60], ['ravi', 'commented on', 'MOB-4', 180], ['daniel', 'finished a step in', 'WEB-7', 1500], ['sofia', 'finished', 'ONB-1', 1600]] as const).map(([who, text, task, minutes]) => ({ id: task + who, text, projectId: null, createdAt: new Date(Date.now() - minutes * 60_000).toISOString(), actor: space.person(who)!, task: space.task(task)! })), [space]);
  const box = useRef<HTMLDivElement>(null);
  const cursor = useRef<SVGSVGElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const [said, setSaid] = useState('');
  const run = useRef(playing);
  useEffect(() => { run.current = playing; }, [playing]);

  useEffect(() => {
    if (calm()) return;
    let alive = true;
    const win = box.current!.parentElement!;
    void (async () => {
      const spot = { x: win.clientWidth * 0.72, y: win.clientHeight * 0.8 };
      await wait(1700);
      while (alive) {
        if (!box.current) return; // the page was left while waiting
        const rows = [...box.current.querySelectorAll<HTMLElement>('.trow')].slice(0, 3);
        for (const row of rows) {
          while (alive && (!run.current || document.hidden || scrollY > innerHeight)) await wait(400);
          if (!alive || !cursor.current) return;
          const check = row.querySelector<HTMLElement>('.check')!;
          const [a, b] = [check.getBoundingClientRect(), win.getBoundingClientRect()];
          const scale = b.width / win.offsetWidth;
          const to = { x: (a.left - b.left) / scale + 9, y: (a.top - b.top) / scale + 9 };
          if (to.y > win.clientHeight - 20) break;
          await cursor.current.animate({ transform: [`translate(${spot.x}px,${spot.y}px)`, `translate(${to.x}px,${to.y}px)`] }, { duration: 900, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished;
          if (!alive || !cursor.current || !note.current) return;
          Object.assign(spot, to);
          cursor.current.animate({ scale: [1, 0.8, 1] }, 220);
          setDone((d) => [...d, row.dataset.flip!]);
          setSaid(`${row.querySelector('.name')!.textContent} is done`);
          note.current.animate({ transform: ['translateY(24px)', 'none', 'none', 'translateY(8px)'], opacity: [0, 1, 1, 0], offset: [0, 0.12, 0.88, 1] }, { duration: 2300, easing: 'ease-out' });
          await wait(2500);
        }
        await wait(900);
        if (alive) setDone([]);
        await wait(700);
      }
    })();
    return () => { alive = false; };
  }, []);

  // Only the look of the row changes, so the list keeps its place while the pointer works through it.
  useEffect(() => {
    box.current!.querySelectorAll<HTMLElement>('.trow').forEach((row) => {
      const on = done.includes(row.dataset.flip!);
      row.classList.toggle('done', on);
      row.classList.toggle('arrive', on);
      row.querySelector('.check')!.setAttribute('aria-checked', String(on));
    });
  }, [done]);

  const mine = space.tasks.filter((t) => t.assigneeId === space.me.id && !isDone(t)).sort(byDue).slice(0, 3);
  return (
    <SpaceProvider value={space}>
      <div className="wbar"><i /><i /><i /></div>
      <div ref={box} className="contents">
        {small ? <div className="page"><section className="panel"><header><h2>Next for you</h2></header>{mine.map((t) => <TaskRow key={t.id} task={t} />)}</section><section className="panel" style={{ marginTop: 14 }}><header><h2>All projects today</h2></header><Network /></section></div>
          : <Frame rail={{ path: ['home'], counts: { inbox: 3, chat: 2 }, workspaces: [], onSwitch: none }} onSearch={none} onMenu={none}><HomeView activity={activity} /></Frame>}
      </div>
      <div className="ping0" ref={note}><Icon name="check" /><span>{said}</span></div>
      <svg className="cur" viewBox="0 0 24 24" ref={cursor}><path d="M4 2l16 9-7 2-3 7z" fill="#10133A" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
    </SpaceProvider>
  );
}
