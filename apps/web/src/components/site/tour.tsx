'use client';
import { DEMO_LOGIN, ROLE_LABEL, type Role, type TaskStatus } from '@trestle/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useInBrowser, useSmallScreen } from '@/hooks/screen';
import { SpaceProvider, useSpace } from '@/hooks/space';
import { calm } from '@/lib/motion';
import { sampleParts, sampleSpace } from '@/lib/sample';
import type { Task } from '@/lib/types';
import { Frame } from '@/components/app/frame';
import { MessageText } from '@/components/chat/message-text';
import { Board } from '@/components/project/board';
import { TaskRow } from '@/components/project/rows';
import { Avatar, KeyBox, RoleTag, roleColor, vars } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { type Look, look } from './pan';
import { ProjectPaces } from './sections';

const TICK = 1200; // one step of the tour, in milliseconds
const none = () => {};

type Parts = ReturnType<typeof sampleParts>;
interface Scene {
  role: Role; title: string; caption: string; path: string[]; steps: number;
  /** Changes to the sample tasks at a step, so the real app screens move as if someone used them. */
  change?: (step: number, tasks: Task[]) => Task[];
  /** Message shown at a step, like the app's own notices. */
  ping?: Record<number, string>;
  /** Where to look at each step on screens too small for the whole page. */
  looks: Look[];
  body: (step: number) => React.ReactNode;
}

const setStatus = (tasks: Task[], id: string, status: TaskStatus) => tasks.map((t) => (t.id === id ? { ...t, status, completedOn: status === 'DONE' ? t.due : null } : t));

const SCENES: Scene[] = [
  {
    role: 'FOUNDER', title: 'Set up and add the team', caption: 'Nikhil, the founder, signs up, sets up Northwind Studio and adds everyone with a role.', path: ['settings'], steps: 10,
    ping: { 2: 'Asha Nair joined as Admin', 4: 'Sofia Reyes joined as Manager', 6: 'Daniel Okafor joined as Employee' },
    looks: Array(10).fill({ down: 1 }), // the newest person
    body: (step) => <Members step={step} />,
  },
  {
    role: 'MANAGER', title: 'Plan the work', caption: 'Sofia, a manager, adds tasks to the website project and gives each one to someone.', path: ['projects', 'WEB'], steps: 9,
    change: (step, tasks) => (step >= 2 ? [{ ...tasks.find((t) => t.projectId === 'WEB' && t.status === 'TODO')!, id: 'WEB-NEW', code: 'WEB-12', title: 'Write the launch email', assigneeId: 'tom', priority: 2, comments: 0, files: 0, stepsDone: 0, stepsTotal: 3, position: -1 }, ...tasks] : tasks),
    ping: { 2: 'Task added for Tom Whitfield', 5: 'Tom was told about his new task' },
    looks: [0, 0, 0, 0, 1, 1, 2, 3, 3].map((col) => ({ col })),
    body: () => <ProjectBoard projectKey="WEB" />,
  },
  {
    role: 'TEAM_LEAD', title: 'Move it forward', caption: 'Ravi leads the mobile app. He moves cards across the board as the work moves.', path: ['projects', 'MOB'], steps: 9,
    change: (step, tasks) => {
      const mob = tasks.filter((t) => t.projectId === 'MOB');
      const doing = mob.find((t) => t.status === 'IN_PROGRESS');
      const todo = mob.find((t) => t.status === 'TODO');
      let next = tasks;
      if (step >= 2 && doing) next = setStatus(next, doing.id, 'IN_REVIEW');
      if (step >= 5 && todo) next = setStatus(next, todo.id, 'IN_PROGRESS');
      return next;
    },
    ping: { 2: 'Moved to In review', 5: 'Moved to In progress' },
    looks: [1, 1, 2, 2, 0, 1, 2, 3, 3].map((col) => ({ col })), // follows the cards
    body: () => <ProjectBoard projectKey="MOB" />,
  },
  {
    role: 'EMPLOYEE', title: 'Finish your tasks', caption: 'Daniel sees only his own work. He ticks tasks off and everyone sees it at once.', path: ['tasks'], steps: 8,
    change: (step, tasks) => {
      const mine = tasks.filter((t) => t.assigneeId === DEMO_LOGIN.EMPLOYEE && t.status !== 'DONE').slice(0, 2);
      let next = tasks;
      if (step >= 2 && mine[0]) next = setStatus(next, mine[0].id, 'DONE');
      if (step >= 5 && mine[1]) next = setStatus(next, mine[1].id, 'DONE');
      return next;
    },
    ping: { 2: 'Task finished', 5: 'Task finished' },
    looks: [0, 0, 0, 0, 0.5, 0.5, 1, 1].map((down) => ({ down })),
    body: () => <MyTasks />,
  },
  {
    role: 'EMPLOYEE', title: 'Talk it through', caption: 'Each project has its own chat. Mention someone, link a task, or drop in a file.', path: ['chat'], steps: 10,
    looks: Array(10).fill({ down: 1 }),
    body: (step) => <Chat step={step} />,
  },
  {
    role: 'ADMIN', title: 'See how it is going', caption: 'Asha sees every project against its plan, so a delay shows while there is still time to fix it.', path: ['reports'], steps: 8,
    looks: [0, 0, 0.5, 0.5, 1, 1, 1, 1].map((down) => ({ down })),
    body: () => <Progress />,
  },
];

/** A section on the website that plays through the app with the demo people, like a short video. */
export function Tour({ playing }: { playing: boolean }) {
  return (
    <section className="sec" id="tour">
      <h2>See it in action</h2>
      <p className="intro">A short tour of Taskmarg with the sample company, through the eyes of a founder, an admin, a manager, a team lead and an employee.</p>
      {useInBrowser() ? <Player playing={playing} /> : <div className="tourwin" />}
    </section>
  );
}

function Player({ playing }: { playing: boolean }) {
  const [at, setAt] = useState(0);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(() => calm());
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const scene = SCENES[at]!;
  const running = playing && !paused && seen;

  // Plays only while the section is on screen.
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSeen(!!e?.isIntersecting), { threshold: 0.35 });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      if (step + 1 < SCENES[at]!.steps) return setStep(step + 1);
      setAt((at + 1) % SCENES.length);
      setStep(0);
    }, TICK);
    return () => clearInterval(timer);
  }, [running, at, step]);

  const parts = useMemo(sampleParts, []);
  const space = useMemo(() => {
    const tasks = scene.change ? scene.change(step, parts.tasks) : parts.tasks;
    return sampleSpace(scene.role, { ...parts, tasks });
  }, [scene, step, parts]);
  const small = useSmallScreen();
  useEffect(() => { const to = SCENES[at]!.looks[step]!; look(box.current?.querySelector('.page'), small ? to : { ...to, down: 0 }); }, [at, step, small]);
  const ping = scene.ping?.[step] ?? Object.entries(scene.ping ?? {}).filter(([k]) => Number(k) <= step && step - Number(k) < 2).map(([, v]) => v).at(-1);
  const go = (i: number) => { setAt(i); setStep(0); };

  return (
    <div className="tour" ref={box}>
      <div className="tourwin win" inert aria-hidden="true">
        <SpaceProvider value={space}>
          <div className="wbar"><i /><i /><i /></div>
          <div className="contents" key={at}>
            <Frame rail={{ path: scene.path, counts: { inbox: 2, chat: scene.path[0] === 'chat' ? 0 : 1 }, workspaces: [], onSwitch: none }} onSearch={none} onMenu={none}>{scene.body(step)}</Frame>
          </div>
          {ping && <div className="tourping" key={`${at}-${ping}`}><Icon name="check" /><span>{ping}</span></div>}
        </SpaceProvider>
        <div className="tourcap" key={`cap${at}`} style={vars({ '--c': roleColor(scene.role) })}>
          <Avatar person={space.me} /><div><b>{space.me.name}</b> <span className="tag role">{ROLE_LABEL[scene.role]}</span><p>{scene.caption}</p></div>
        </div>
      </div>
      <div className="tourbar">
        <button className="btn ghost icon" onClick={() => setPaused(!paused)} aria-label={paused ? 'Play the tour' : 'Pause the tour'}><Icon name={paused ? 'play' : 'pause'} /></button>
        <ol aria-label="Chapters">
          {SCENES.map((s, i) => (
            <li key={s.title}>
              <button aria-current={i === at ? 'step' : undefined} onClick={() => go(i)} style={vars({ '--c': roleColor(s.role) })}>
                <i className="fill" style={{ width: i < at ? '100%' : i === at ? `${((step + (running ? 1 : 0)) / s.steps) * 100}%` : 0, transitionDuration: i === at && running ? `${TICK}ms` : '0ms' }} />
                <span className="small">{ROLE_LABEL[s.role]}</span><b>{s.title}</b>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Members({ step }: { step: number }) {
  const { people } = useSpace();
  const order = ['nikhil', 'asha', 'grace', 'sofia', 'ravi', 'daniel', 'maya', 'tom'];
  const shown = order.slice(0, Math.min(order.length, 1 + Math.floor(step * 0.9))).map((id) => people.find((p) => p.id === id)!).filter(Boolean);
  return (
    <>
      <div className="head"><h1>Members</h1></div>
      <section className="panel">
        <header><h2>{shown.length} {shown.length === 1 ? 'person' : 'people'} in Northwind Studio</h2><span className="btn main push"><Icon name="plus" />Add person</span></header>
        {shown.map((p) => <div className="line tourin" key={p.id}><Avatar person={p} /><div><b style={{ fontWeight: 600 }}>{p.name}</b><br /><span className="small muted">{p.jobTitle}</span></div><RoleTag role={p.role} /></div>)}
      </section>
    </>
  );
}

function ProjectBoard({ projectKey }: { projectKey: string }) {
  const { project, tasksOf } = useSpace();
  const p = project(projectKey)!;
  return (
    <>
      <div className="head"><div className="row" style={{ gap: 12 }}><KeyBox project={p} /><h1>{p.name}</h1></div></div>
      <Board project={p} tasks={tasksOf(p.id)} />
    </>
  );
}

function MyTasks() {
  const { tasks, me } = useSpace();
  const mine = tasks.filter((t) => t.assigneeId === me.id).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 6);
  return (
    <>
      <div className="head"><h1>My Tasks</h1></div>
      <section className="panel"><header><h2>Assigned to you</h2></header>{mine.map((t) => <TaskRow key={t.id} task={t} />)}</section>
    </>
  );
}

const TALK: [string, string, string?][] = [
  ['maya', 'Pricing page design is in review now.'],
  ['asha', '@Daniel Okafor can we launch it with WEB-7?'],
  ['daniel', 'Yes, both will be ready on time. Notes attached.', 'release-notes.pdf'],
  ['ravi', 'Great. I moved MOB-4 to In review.'],
];
function Chat({ step }: { step: number }) {
  const { person, me, project } = useSpace();
  const shown = TALK.slice(0, Math.min(TALK.length, Math.floor((step + 1) / 2)));
  const typing = shown.length < TALK.length && step % 2 === 0 && step > 0 ? person(TALK[shown.length]![0]) : null;
  const web = project('WEB')!;
  return (
    <section className="panel tourchat">
      <header><KeyBox project={web} small /><div><b>{web.name}</b><br /><span className="small muted">Project chat</span></div></header>
      <div className="msgs">
        {shown.map(([who, text, file]) => {
          const mine = who === me.id;
          return (
            <div key={text} className={`msg tourin ${mine ? 'me' : ''}`}>
              {!mine && <Avatar person={person(who)} />}
              <div>
                <p className="small"><b>{mine ? 'You' : person(who)!.name}</b></p>
                <div className="bubble"><MessageText text={text} /></div>
                {file && <div className="sent"><span className="fchip"><Icon name="file" /><span className="trunc">{file}</span><span className="small muted num">240 KB</span><Icon name="down" /></span></div>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="typing small muted">{typing && <>{typing.name} is typing<span className="dots"><i /><i /><i /></span></>}</p>
      <div className="compose"><span className="btn ghost icon"><Icon name="clip" /></span><span className="btn ghost icon"><Icon name="smile" /></span><span className="in">Message {web.name}</span><span className="btn main"><Icon name="send" />Send</span></div>
    </section>
  );
}

function Progress() {
  return (
    <>
      <div className="head"><h1>Reports</h1></div>
      <section className="panel tourin" style={{ padding: '18px 20px' }}><header style={{ padding: 0, marginBottom: 10 }}><h2>Every project against its plan</h2></header><div className="tourpaces"><ProjectPaces keys={['WEB', 'MOB', 'ONB', 'CAM', 'PAY']} /></div></section>
    </>
  );
}
