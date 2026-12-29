'use client';
import { PLANS, PLAN_INFO, ROLES, ROLE_ABOUT, ROLE_LABEL, STATUS_LABEL, type TaskStatus, priceCents, roleName } from '@trestle/shared';
import Link from 'next/link';
import { type KeyboardEvent, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { useInBrowser, useSmallScreen } from '@/hooks/screen';
import { SpaceProvider, useSpace } from '@/hooks/space';
import { calm } from '@/lib/motion';
import { sampleParts, sampleSpace } from '@/lib/sample';
import type { Task } from '@/lib/types';
import { pace } from '@/lib/tasks';
import { MessageText } from '@/components/chat/message-text';
import { Board } from '@/components/project/board';
import { Calendar } from '@/components/project/calendar';
import { TaskTable } from '@/components/project/list';
import { PaceBar } from '@/components/project/rows';
import { Timeline } from '@/components/project/timeline';
import { RightsTable } from '@/components/settings/members';
import { Avatar, KeyBox, PaceText, roleColor, vars } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { SITE_VIEWS, type SiteView } from './footer';
import { useOpenDemo } from './demo';
import { useLoop } from './loop';
import { type Look, look } from './pan';

/** Shows its content with the sample company. The dates in it depend on the visitor's clock, so it is drawn in the browser. */
export function Sample({ children }: { children: React.ReactNode }) {
  const space = useMemo(sampleSpace, []);
  return useInBrowser() ? <SpaceProvider value={space}>{children}</SpaceProvider> : null;
}

export function ProjectPaces({ keys }: { keys: string[] }) {
  const { project, tasksOf } = useSpace();
  return keys.map((k) => { const p = project(k)!; const v = pace(tasksOf(k)); return <div className="mp" key={k}><span className="row"><KeyBox project={p} small /><b>{p.name}</b><span className="push small"><PaceText pace={v} /></span></span><PaceBar project={p} value={v} /></div>; });
}

function Stage({ view }: { view: SiteView }) {
  const { project, tasksOf } = useSpace();
  const p = project(view === 'timeline' ? 'PAY' : 'WEB')!;
  const tasks = tasksOf(p.id);
  return { board: <Board project={p} tasks={tasks} />, list: <div className="panel scroll"><TaskTable tasks={tasks} /></div>, calendar: <Calendar tasks={tasks} />, timeline: <Timeline tasks={tasks} /> }[view];
}

const NEXT: Record<TaskStatus, TaskStatus> = { TODO: 'IN_PROGRESS', IN_PROGRESS: 'IN_REVIEW', IN_REVIEW: 'DONE', DONE: 'DONE' };
/** What each view shows at each step where it does not fit: the board follows the card that moves, the timeline goes ahead, and the others go down. */
const LOOKS: Record<SiteView, Look[]> = {
  board: [0, 1, 2, 3, 3, 3, 0].map((col) => ({ col })),
  timeline: [0, 1, 2, 3, 3, 2, 0].map((ahead) => ({ ahead })),
  list: [0, 0.25, 0.5, 0.75, 1, 1, 0].map((down) => ({ down })),
  calendar: [0, 0, 0.5, 1, 1, 1, 0].map((down) => ({ down })),
};
/** The project views with work moving through them: one card a step, then everything goes back and it plays again. */
function LiveStage({ view, playing, stage }: { view: SiteView; playing: boolean; stage: RefObject<HTMLDivElement | null> }) {
  const step = useLoop(stage, 7, 1700, playing);
  const small = useSmallScreen();
  useEffect(() => { const to = LOOKS[view][step]!; look(stage.current?.firstElementChild, small ? to : { ...to, down: 0 }); }, [stage, view, step, small]);
  const parts = useMemo(sampleParts, []);
  const key = view === 'timeline' ? 'PAY' : 'WEB';
  // The first card waiting in each of the first three columns moves one column on.
  const moving = useMemo(() => (['TODO', 'IN_PROGRESS', 'IN_REVIEW'] as const).map((st) => parts.tasks.find((t) => t.projectId === key && t.status === st)).filter((t): t is Task => !!t), [parts, key]);
  const space = useMemo(() => {
    const moved = new Map(moving.slice(0, Math.min(step, moving.length)).map((t) => [t.id, NEXT[t.status]]));
    return sampleSpace('ADMIN', { ...parts, tasks: parts.tasks.map((t) => (moved.has(t.id) ? { ...t, status: moved.get(t.id)!, completedOn: moved.get(t.id) === 'DONE' ? t.due : null } : t)) });
  }, [parts, moving, step]);
  const last = step >= 1 && step <= moving.length ? moving[step - 1] : undefined;
  return (
    <div style={{ height: '100%' }}>
      <SpaceProvider value={space}><Stage view={view} /></SpaceProvider>
      {last && <div className="tourping" key={step}><Icon name="check" /><span>{last.title} moved to {STATUS_LABEL[NEXT[last.status]]}</span></div>}
    </div>
  );
}

export function Views({ view, onView, playing }: { view: SiteView; playing: boolean; onView: (v: SiteView) => void }) {
  const tabs = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = SITE_VIEWS[(SITE_VIEWS.indexOf(view) + step + SITE_VIEWS.length) % SITE_VIEWS.length]!;
    onView(next);
    tabs.current!.querySelector<HTMLElement>(`#tab-${next}`)!.focus();
  };
  return (
    <section className="sec" id="views">
      <h2>One set of tasks, four ways to look</h2><p className="intro">Designers like boards and managers like dates. Change a task once and every view follows.</p>
      <div className="tabs" role="tablist" aria-label="Project views" ref={tabs} onKeyDown={keys}>{SITE_VIEWS.map((v) => <button key={v} id={`tab-${v}`} role="tab" aria-selected={view === v} aria-controls="stage" tabIndex={view === v ? 0 : -1} onClick={() => onView(v)}>{v[0]!.toUpperCase() + v.slice(1)}</button>)}</div>
      <div id="stage" role="tabpanel" aria-label={`Picture of the ${view} view`}><div className="stage" ref={stage} inert aria-hidden="true"><div key={view}>{useInBrowser() && <LiveStage view={view} playing={playing} stage={stage} />}</div></div></div>
    </section>
  );
}

const LOAD: [string, ...number[]][] = [['ravi', 2, 1, 1, 2, 2], ['daniel', 2, 2, 2, 2, 3], ['karan', 4, 1, 2, 2, 1]];
function Load() {
  const { person } = useSpace();
  return LOAD.map(([who, ...n]) => <div key={who}><Avatar person={person(who)} size="s" />{n.map((v, i) => <i key={i} className={`cell ${v > 2 ? 'over' : ''}`} style={vars({ '--i': i * 3 }, { background: `rgba(var(--heat),${0.1 + v * 0.12})` })}>{v}</i>)}</div>);
}
const QUOTES = [['lena', 'The second option is clearest. Can we lead with the time saved?'], ['tom', 'Done. The intro is now 34 words.']] as const;
/** Lena's comment stays; Tom types, his reply arrives, and after a pause the reply goes and it plays again. */
function Quotes() {
  const { person } = useSpace();
  const box = useRef<HTMLDivElement>(null);
  const step = useLoop(box, 7, 1100);
  const shown = step >= 3 ? 2 : 1;
  const typing = step >= 1 && step < 3 ? person(QUOTES[1][0]) : null;
  return (
    <div ref={box} className="quotes0">
      {QUOTES.slice(0, shown).map(([who, text], i) => <div className="row tourin" key={who} style={{ alignItems: 'flex-start', marginTop: i * 10 }}><Avatar person={person(who)} /><div className="bub"><b>{person(who)!.name}</b><p>{text}</p></div></div>)}
      {typing && <div className="row tourin" style={{ alignItems: 'center', marginTop: shown * 10 }}><Avatar person={typing} /><span className="small muted">{typing.name} is typing<span className="dots"><i /><i /><i /></span></span></div>}
    </div>
  );
}
function Found() {
  const { task } = useSpace();
  return ['WEB-5', 'WEB-7'].map((id, i) => <div key={id} className={i ? '' : 'on'}><Icon name="check" /><b className="trunc">{task(id)!.title}</b><span className="small muted push">{id}</span></div>);
}

export function Features() {
  return (
    <section className="sec" id="features">
      <h2>Everything the team needs to finish</h2><p className="intro">The tools people use every day, without the setup that slows them down.</p>
      <div className="bento">
        <div className="b1"><h3>Progress you can trust</h3><p>Each bar compares finished work with what the plan expected by today.</p><div className="ui"><Sample><ProjectPaces keys={['ONB', 'WEB', 'PAY']} /></Sample></div></div>
        <div className="b2"><h3>Balanced workloads</h3><p>Spot who is overloaded before you hand out more.</p><div className="ui heat0" aria-hidden="true"><Sample><Load /></Sample></div></div>
        <div className="b3"><h3>Decisions stay with the task</h3><p>Comments, files and history in one place.</p><div className="ui"><Sample><Quotes /></Sample></div></div>
        <div className="b4"><h3>Find anything in a second</h3><p>Press Ctrl K or Cmd K to jump to any task, project or page.</p><div className="ui find0" aria-hidden="true"><div><Icon name="search" /><span className="type">pricing</span></div><Sample><Found /></Sample></div></div>
      </div>
    </section>
  );
}

const TALK: readonly (readonly [string, string, string?])[] = [
  ['maya', 'Pricing page design is in review now.'],
  ['asha', 'Looks good. Can we launch it with WEB-7?'],
  ['daniel', 'Yes, both will be ready on time.'],
  ['maya', 'Here is the final version.', 'pricing-final.png'],
];
/** A conversation that plays out message by message, with typing in between, then starts over. */
function ChatPicture() {
  const { person, me } = useSpace();
  const box = useRef<HTMLDivElement>(null);
  const step = useLoop(box, TALK.length * 2 + 3, 1100);
  const shown = Math.min(TALK.length, Math.floor((step + 1) / 2));
  const next = TALK[shown];
  const typing = step % 2 === 0 && next && next[0] !== me.id ? person(next[0]) : null;
  return (
    <div ref={box} className="chat0">
      {TALK.slice(0, shown).map(([who, text, file], i) => {
        const mine = who === me.id;
        return (
          <div key={i} className={`msg tourin ${mine ? 'me' : ''}`} style={vars({ '--i': 0 })}>
            {!mine && <Avatar person={person(who)} />}
            <div><p className="small"><b>{mine ? 'You' : person(who)!.name}</b></p><div className="bubble"><MessageText text={text} /></div>{file && <div className="sent"><span className="pic0"><Icon name="file" />{file}</span></div>}</div>
          </div>
        );
      })}
      <p className="typing small muted">{typing && <>{typing.name} is typing<span className="dots"><i /><i /><i /></span></>}</p>
    </div>
  );
}
export function ChatSection() {
  const { open, enabled } = useOpenDemo();
  return (
    <section className="sec" id="livechat">
      <div className="split">
        <div><h2>Talk where the work is</h2><p className="intro">Every project has its own channel. Mention a teammate, or type a task code and it becomes a link to the task.</p>{enabled ? <button className="btn big" onClick={() => open('ADMIN')}>Try the chat</button> : <Link className="btn big" href="/signup">Start free</Link>}</div>
        <div className="stage chatdemo" inert aria-hidden="true"><div><Sample><ChatPicture /></Sample></div></div>
      </div>
    </section>
  );
}

export function RolesSection() {
  const { open, enabled } = useOpenDemo();
  return (
    <section className="sec" id="roles">
      <h2>Everyone sees what they need</h2><p className="intro">Six roles decide who can change what. {enabled && 'Pick one to open the demo as that person.'}</p>
      <div className="rolerow">{[...ROLES].reverse().map((r) => <button key={r} disabled={!enabled} onClick={() => open(r)} style={vars({ '--c': roleColor(r) })}><b>{ROLE_LABEL[r]}</b><span>{ROLE_ABOUT[r]}</span>{enabled && <em>Open as {roleName(r)}</em>}</button>)}</div>
      <details className="cmp"><summary>Compare all permissions<Icon name="plus" /></summary><RightsTable /></details>
    </section>
  );
}

export function Pricing() {
  const [yearly, setYearly] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const choose = (on: boolean) => { setYearly(on); if (!calm()) box.current!.querySelectorAll('.tick strong').forEach((e) => e.animate({ transform: ['translateY(-40%)', 'none'], opacity: [0, 1] }, { duration: 300, easing: 'ease-out' })); };
  return (
    <section className="sec" id="pricing" ref={box}>
      <h2>Simple pricing</h2>
      <div className="row wrap" style={{ marginTop: 22 }}><p className="intro" style={{ margin: 0 }}>Free for five people. Change or cancel whenever you like.</p><div className="seg push" role="group" aria-label="Billing period"><button aria-pressed={!yearly} onClick={() => choose(false)}>Monthly</button><button aria-pressed={yearly} onClick={() => choose(true)}>Yearly, save 20%</button></div></div>
      <div className="price">
        {PLANS.map((p, i) => {
          const cents = priceCents(p, yearly);
          return (
            <div className="tick" key={p}>
              <div><h3>{PLAN_INFO[p].label}</h3><strong>${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}</strong><p className="small" style={{ marginTop: 6, fontWeight: 600 }}>{i ? `per member per month${yearly ? ', billed yearly' : ''}` : 'for as long as you like'}</p></div>
              <div><ul>{PLAN_INFO[p].features.map((f) => <li key={f}><Icon name="check" />{f}</li>)}</ul><Link className={`btn ${i === 1 ? 'ink' : ''}`} href="/signup">{i ? `Start with ${PLAN_INFO[p].label}` : 'Start free'}</Link></div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const FAQ = [
  ['Do I need a credit card to start?', 'No. The free plan has no time limit. You only pay when an admin chooses a paid plan.'],
  ['Who can change what?', 'It depends on the role. Founders and admins manage everything, and only a founder can change another founder. HR adds and removes employees, team leads and managers, and corrects attendance. Managers run every project and choose who is on it, team leads do the same for the projects they lead, and employees update their own tasks.'],
  ['Is team chat included?', 'Yes, on every plan. Each project gets its own channel, and you can message anyone directly.'],
  ['What happens if we go back to Free?', 'Nothing is deleted and you can keep working on what you have. You cannot add projects or people beyond the free limits until you upgrade again.'],
  ['Can we bring our existing work?', 'Yes. Import tasks from a CSV file, match your columns, and check a preview before anything is saved.'],
] as const;
export const Faq = () => (
  <section className="sec" id="faq" style={{ paddingBottom: 110 }}><h2 style={{ marginBottom: 34 }}>Questions</h2>{FAQ.map(([q, a]) => <details key={q}><summary>{q}<Icon name="plus" /></summary><p>{a}</p></details>)}</section>
);
