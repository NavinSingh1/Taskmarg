'use client';
import { type Announcements, type CollisionDetection, DndContext, type DragEndEvent, type DragOverEvent, DragOverlay, KeyboardCode, KeyboardSensor, MouseSensor, TouchSensor, type UniqueIdentifier, closestCorners, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { STATUSES, STATUS_LABEL, type TaskStatus } from '@trestle/shared';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useInBrowser } from '@/hooks/screen';
import { useSpace } from '@/hooks/space';
import { isLate } from '@/lib/tasks';
import type { Project, Task } from '@/lib/types';
import { useNewTask } from '@/components/app/dialogs';
import { Avatar, DueText, LabelTag, PriorityBars, StatusDot } from '@/components/ui/bits';
import { Flip } from '@/components/ui/flip';
import { Icon } from '@/components/ui/icon';

function CardBody({ task }: { task: Task }) {
  const { person } = useSpace();
  return (
    <>
      <span className="t">{task.title}</span>
      <span className="meta">
        <LabelTag label={task.label} /><PriorityBars priority={task.priority} />
        {task.stepsTotal > 0 && <span className="num" title="Steps finished"><Icon name="check" />{task.stepsDone}/{task.stepsTotal}</span>}
        {task.comments > 0 && <span className="num" title="Comments"><Icon name="comment" />{task.comments}</span>}
        {task.files > 0 && <span className="num" title="Files"><Icon name="clip" />{task.files}</span>}
      </span>
      <span className="meta"><DueText task={task} /><span className="push"><Avatar person={person(task.assigneeId)} size="s" /></span></span>
    </>
  );
}

function Card({ task, marked }: { task: Task; marked: boolean }) {
  const { works, act } = useSpace();
  const may = works(task);
  const drag = useDraggable({ id: task.id, disabled: !may });
  const drop = useDroppable({ id: task.id });
  return (
    <button
      ref={(e) => { drag.setNodeRef(e); drop.setNodeRef(e); }} className={`card ${isLate(task) ? 'islate' : ''} ${drag.isDragging ? 'drag' : ''} ${marked ? 'gapbefore' : ''}`}
      data-flip={task.id} data-task={task.code} onClick={() => act.open(task.id)} {...(may ? { ...drag.listeners, 'aria-describedby': drag.attributes['aria-describedby'], 'aria-roledescription': 'card' } : {})}
    ><CardBody task={task} /></button>
  );
}

function Column({ status, tasks, project, over, before }: { status: TaskStatus; tasks: Task[]; project: Project; over: boolean; before: string | null }) {
  const { manages } = useSpace();
  const newTask = useNewTask();
  const { setNodeRef } = useDroppable({ id: status });
  return (
    <section ref={setNodeRef} className={`col ${over ? 'over' : ''}`} data-col={STATUSES.indexOf(status)} aria-label={STATUS_LABEL[status]}>
      <header><StatusDot status={status} />{STATUS_LABEL[status]}<span className="muted num" style={{ fontWeight: 400 }}>{tasks.length}</span></header>
      {tasks.map((t) => <Card key={t.id} task={t} marked={before === t.id} />)}
      {manages(project) && <button className="add" onClick={() => newTask({ projectId: project.id, status })}><Icon name="plus" />Add task</button>}
    </section>
  );
}

const isColumn = (id: UniqueIdentifier) => (STATUSES as readonly string[]).includes(String(id));

/** The card under the pointer, or else the column. With the keyboard the middle of the dragged card counts as the pointer. */
const underneath: CollisionDetection = (args) => {
  const r = args.collisionRect;
  const hits = pointerWithin({ ...args, pointerCoordinates: args.pointerCoordinates ?? { x: r.left + r.width / 2, y: r.top + r.height / 2 } });
  const cards = hits.filter((h) => !isColumn(h.id) && h.id !== args.active.id);
  if (cards.length) return cards;
  const columns = hits.filter((h) => isColumn(h.id));
  return columns.length ? columns : closestCorners({ ...args, droppableContainers: args.droppableContainers.filter((c) => isColumn(c.id)) });
};

/** Drag with a mouse, press and hold on a touch screen, or press Space and use the arrow keys. */
export function Board({ project, tasks }: { project: Project; tasks: Task[] }) {
  const { act, task: find } = useSpace();
  const [active, setActive] = useState<string | null>(null);
  const [target, setTarget] = useState<{ status: TaskStatus; before: string | null } | null>(null);
  const inBrowser = useInBrowser();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      keyboardCodes: { start: [KeyboardCode.Space], cancel: [KeyboardCode.Esc], end: [KeyboardCode.Space, KeyboardCode.Enter] },
      coordinateGetter: (e, { currentCoordinates: c, context }) => {
        const [first, second] = STATUSES.map((id) => context.droppableRects.get(id));
        const across = first && second ? second.left - first.left : 260;
        const step = { ArrowRight: { x: across, y: 0 }, ArrowLeft: { x: -across, y: 0 }, ArrowDown: { x: 0, y: 60 }, ArrowUp: { x: 0, y: -60 } }[e.code];
        if (!step) return undefined;
        e.preventDefault();
        return { x: c.x + step.x, y: c.y + step.y };
      },
    }),
  );

  const place = ({ active: a, over }: DragOverEvent | DragEndEvent) => {
    if (!over) return null;
    const id = String(over.id);
    if (isColumn(id)) return { status: id as TaskStatus, before: null };
    const card = find(id);
    if (!card || id === a.id) return null;
    const column = tasks.filter((t) => t.status === card.status && t.id !== a.id);
    const box = a.rect.current.translated;
    const below = !!box && box.top + box.height / 2 > over.rect.top + over.rect.height / 2;
    return { status: card.status, before: below ? (column[column.findIndex((t) => t.id === id) + 1]?.id ?? null) : id };
  };
  const end = (e: DragEndEvent) => {
    const to = place(e);
    const card = find(String(e.active.id));
    setActive(null);
    setTarget(null);
    if (!to || !card) return;
    const column = tasks.filter((t) => t.status === card.status);
    const next = column[column.findIndex((t) => t.id === card.id) + 1]?.id ?? null;
    if (to.status !== card.status || to.before !== next) void act.move(card, to.status, to.before);
  };

  const name = (id: UniqueIdentifier) => find(String(id))?.title ?? 'The task';
  const spot = (id: UniqueIdentifier) => (isColumn(id) ? STATUS_LABEL[id as TaskStatus] : `${name(id)} in ${STATUS_LABEL[find(String(id))?.status ?? 'TODO']}`);
  const announcements: Announcements = {
    onDragStart: ({ active: a }) => `${name(a.id)} is picked up. Use the arrow keys to move it, Space to drop it and Escape to cancel.`,
    onDragOver: ({ active: a, over }) => (over ? `${name(a.id)} is over ${spot(over.id)}.` : undefined),
    onDragEnd: ({ active: a, over }) => (over ? `${name(a.id)} was dropped on ${spot(over.id)}.` : `${name(a.id)} was put back.`),
    onDragCancel: ({ active: a }) => `${name(a.id)} was put back.`,
  };
  const dragged = find(active);
  return (
    <DndContext
      id="board" sensors={sensors} collisionDetection={underneath} accessibility={{ announcements }}
      onDragStart={(e) => setActive(String(e.active.id))} onDragOver={(e) => setTarget(place(e))} onDragMove={(e) => { const p = place(e); setTarget((t) => (t?.status === p?.status && t?.before === p?.before ? t : p)); }} onDragEnd={end} onDragCancel={() => { setActive(null); setTarget(null); }}
    >
      <Flip className="board">
        {STATUSES.map((s) => <Column key={s} status={s} project={project} tasks={tasks.filter((t) => t.status === s)} over={target?.status === s} before={target?.status === s ? target.before : null} />)}
      </Flip>
      {/* Outside the page, because a page that is still sliding in would shift a fixed element inside it. */}
      {inBrowser && createPortal(<DragOverlay dropAnimation={null}>{dragged && <div className="card lift"><CardBody task={dragged} /></div>}</DragOverlay>, document.body)}
    </DndContext>
  );
}
