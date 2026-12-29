'use client';
import { useQueryClient } from '@tanstack/react-query';
import { LABELS, PRIORITY_LABEL, STATUSES, STATUS_LABEL, type TaskStatus } from '@trestle/shared';
import { type DragEvent, type KeyboardEvent, useRef, useState } from 'react';
import { useConfig, useTask } from '@/hooks/queries';
import { nameOf, useSpace } from '@/hooks/space';
import type { TaskPatch } from '@/hooks/task-actions';
import { ApiError, api } from '@/lib/api';
import { ago, plural } from '@/lib/dates';
import { daysLate, fileSize, isLate } from '@/lib/tasks';
import type { FileInfo, TaskDetail } from '@/lib/types';
import { Avatar, KeyBox, Problem, projectVars } from '@/components/ui/bits';
import { AttachButton, EmojiButton, PickedFiles, SentFiles, insertAt, usePicked } from '@/components/ui/attach';
import { FormError, useForm } from '@/components/ui/form';
import { Icon } from '@/components/ui/icon';
import { Dialog, useUi } from '@/components/ui/overlay';

export function TaskPanel({ id, onClose }: { id: string; onClose: () => void }) {
  return <Dialog id="drawer" label="Task" onClose={onClose}><Loaded key={id} id={id} onClose={onClose} /></Dialog>;
}

function Loaded({ id, onClose }: { id: string; onClose: () => void }) {
  const space = useSpace();
  const [leaving, setLeaving] = useState(false); // a task that is being deleted is not loaded again
  const { data, error, refetch } = useTask(space.id, id, !leaving);
  const close = <button className="btn ghost icon push" onClick={onClose} aria-label="Close" data-autofocus><Icon name="x" /></button>;
  if (data) return <Detail task={data} onClose={onClose} onDelete={() => { setLeaving(true); onClose(); void space.act.remove(data); }} />;
  return (
    <div className="dr">
      <div className="row top0">{close}</div>
      {error ? (error instanceof ApiError && [400, 404].includes(error.status) ? <div className="empty"><b>This task is not available</b><span>It was deleted, or it belongs to a project you cannot open.</span></div> : <Problem error={error} retry={refetch} />)
        : <div className="grid gap-5" role="status" aria-label="Loading">{[70, 100, 100, 85, 60].map((w, i) => <span key={i} className="sk" style={{ height: i ? 40 : 34, width: `${w}%` }} />)}</div>}
    </div>
  );
}

/** Saves when the person leaves the field. Escape puts the old text back. */
function useDraft(value: string, save: (v: string) => void, allowEmpty = false) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    value: draft ?? value,
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onBlur: () => { if (draft !== null && draft.trim() !== value && (draft.trim() || allowEmpty)) save(draft.trim()); setDraft(null); },
    onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Escape' && draft !== null) { e.preventDefault(); e.stopPropagation(); setDraft(null); } },
  };
}

function Detail({ task, onClose, onDelete }: { task: TaskDetail; onClose: () => void; onDelete: () => void }) {
  const space = useSpace();
  const client = useQueryClient();
  const { fail } = useUi();
  const project = space.project(task.projectId);
  const { manage, work } = task.may;
  const set = (patch: TaskPatch) => void space.act.update(task, patch);
  const title = useDraft(task.title, (v) => set({ title: v.replace(/\s+/g, ' ') }));
  const description = useDraft(task.description, (v) => set({ description: v }), true);
  const path = `/workspaces/${space.id}/tasks/${task.id}`;
  const refresh = () => client.invalidateQueries({ queryKey: ['ws', space.id] });
  /** For small changes inside the panel: send, then load the newest version. */
  const run = async (send: Promise<unknown>) => { try { await send; await refresh(); } catch (e) { fail(e); } };
  const others = space.tasksOf(task.projectId).filter((t) => t.id !== task.id);

  const step = useForm({ check: (v) => (v.text ? undefined : { text: '' }), send: async (v, form) => { await api.post(`${path}/steps`, { text: v.text }); form.reset(); await refresh(); } });
  const picked = usePicked();
  const commentBox = useRef<HTMLTextAreaElement>(null);
  const comment = useForm({
    check: (v) => (v.body || picked.files.length ? undefined : { body: 'Write something or attach a file first.' }),
    send: async (v, form) => {
      if (picked.files.length) {
        const data = new FormData();
        if (v.body) data.set('body', v.body);
        picked.files.forEach((f) => data.append('files', f));
        await api.post(`${path}/comments/files`, data);
      } else await api.post(`${path}/comments`, { body: v.body });
      form.reset();
      picked.clear();
      await refresh();
    },
  });

  return (
    <div className="dr" style={project && projectVars(project)}>
      <div className="row top0">
        {project && <span className="row trunc" style={{ fontWeight: 700 }}><KeyBox project={project} small /><span className="trunc">{project.name}, {task.code}</span></span>}
        {manage && <button className="btn ghost icon push" aria-label="Delete task" onClick={onDelete}><Icon name="trash" /></button>}
        <button className={`btn ghost icon ${manage ? '' : 'push'}`} onClick={onClose} aria-label="Close" data-autofocus><Icon name="x" /></button>
      </div>
      <div>
        <textarea className="title" rows={1} aria-label="Task title" maxLength={200} disabled={!manage} {...title} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } else title.onKeyDown(e); }} />
        {isLate(task) && <p className="late" style={{ marginTop: 3 }}>{plural(daysLate(task), 'day')} late{task.dependents.length ? `, holding up ${plural(task.dependents.length, 'other task')}` : ''}</p>}
      </div>
      {!manage && <p className="note"><Icon name="lock" /><span>{work ? 'You can update the status, steps, files and description.' : 'You can read and comment on this task.'} {nameOf(space, task.leadId)} leads this project and can change the rest.</span></p>}

      <div className="props">
        <label htmlFor="t-status">Status</label>
        <select className="in" id="t-status" value={task.status} disabled={!work} onChange={(e) => set({ status: e.target.value as TaskStatus })}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
        <label htmlFor="t-who">Assignee</label>
        <select className="in" id="t-who" value={task.assigneeId ?? ''} disabled={!manage} onChange={(e) => set({ assigneeId: e.target.value || null })}><option value="">Nobody</option>{space.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <label htmlFor="t-priority">Priority</label>
        <select className="in" id="t-priority" value={task.priority} disabled={!manage} onChange={(e) => set({ priority: Number(e.target.value) })}>{PRIORITY_LABEL.map((p, i) => <option key={p} value={i}>{p}</option>)}</select>
        <label htmlFor="t-label">Label</label>
        <select className="in" id="t-label" value={task.label} disabled={!manage} onChange={(e) => set({ label: e.target.value })}>{LABELS.map((l) => <option key={l}>{l}</option>)}</select>
        <label htmlFor="t-start">Start</label>
        <input className="in" id="t-start" type="date" value={task.start} disabled={!manage} onChange={(e) => { if (e.target.value) set({ start: e.target.value }); }} />
        <label htmlFor="t-due">Due</label>
        <input className="in" id="t-due" type="date" value={task.due} disabled={!manage} onChange={(e) => { if (e.target.value) set({ due: e.target.value }); }} />
        <label htmlFor="t-after">Waits for</label>
        <select className="in" id="t-after" value={task.dependsOnId ?? ''} disabled={!manage} onChange={(e) => set({ dependsOnId: e.target.value || null })}><option value="">Nothing</option>{others.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
      </div>

      <label className="field"><span>Description</span><textarea className="in" placeholder={work ? 'What needs to happen, and why?' : 'No description yet.'} maxLength={10000} disabled={!work} {...description} /></label>

      <section>
        <h3>Steps <span className="muted num" style={{ fontWeight: 400 }}>{task.steps.filter((s) => s.done).length} of {task.steps.length}</span></h3>
        <ul className="steps">
          {task.steps.map((s) => (
            <li key={s.id} className={s.done ? 'on' : ''}>
              <button className="check" role="checkbox" aria-checked={s.done} aria-label={s.text} disabled={!work} onClick={() => run(api.patch(`${path}/steps/${s.id}`, { done: !s.done }))}><Icon name="check" /></button>
              <span className={s.done ? 'muted' : ''} style={s.done ? { textDecoration: 'line-through' } : undefined}>{s.text}</span>
              {work && <button className="del" aria-label={`Delete the step ${s.text}`} onClick={() => run(api.delete(`${path}/steps/${s.id}`))}><Icon name="trash" /></button>}
            </li>
          ))}
        </ul>
        {work && <form {...step.form} className="row" style={{ marginTop: 7 }}><input className="in" name="text" maxLength={200} placeholder="Add a step" aria-label="Add a step" autoComplete="off" /><button className="btn" disabled={step.busy}>Add</button></form>}
        <FormError>{step.error}</FormError>
      </section>

      <Files task={task} path={path} run={run} />

      {(task.dependsOn || task.dependents.length > 0) && (
        <section>
          <h3>Linked tasks</h3>
          {task.dependsOn && <p>Waits for <button className="link" onClick={() => space.act.open(task.dependsOn!.id)}>{task.dependsOn.title}</button></p>}
          {task.dependents.map((t) => <p key={t.id}>Needed by <button className="link" onClick={() => space.act.open(t.id)}>{t.title}</button></p>)}
        </section>
      )}

      <section>
        <h3>Comments</h3>
        <ul>
          {task.commentList.map((c) => (
            <li className="top" key={c.id}>
              <Avatar person={space.person(c.author?.id) ?? c.author ?? { name: 'Former member' }} />
              <div className="bub">
                <div className="row" style={{ gap: 6 }}><b>{c.author?.name ?? 'Former member'}</b> <span className="small muted">{ago(c.createdAt)}</span>{(c.author?.id === space.me.id || manage) && <button className="del push muted" aria-label="Delete comment" onClick={() => run(api.delete(`${path}/comments/${c.id}`))}><Icon name="trash" /></button>}</div>
                {c.body && <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.body}</p>}
                <SentFiles files={c.files ?? []} href={(f, inline) => `/api/v1/workspaces/${space.id}/files/${f.id}${inline ? '?inline=1' : ''}`} />
              </div>
            </li>
          ))}
          {!task.commentList.length && <li className="muted">No comments yet.</li>}
        </ul>
        <form {...comment.form} className="gap" style={{ gap: 9, marginTop: 9 }} {...picked.zone}>
          <textarea ref={commentBox} className="in" name="body" maxLength={5000} placeholder="Write a comment. Type @ and a full name to tell someone. Drop or paste files here." aria-label="Write a comment" onPaste={picked.zone.onPaste} />
          <PickedFiles files={picked.files} onRemove={picked.remove} />
          <FormError>{comment.fields.body || comment.error}</FormError>
          <div className="row" style={{ gap: 4 }}>
            <AttachButton onPick={picked.add} disabled={comment.busy} />
            <EmojiButton onPick={(e) => insertAt(commentBox.current, e)} />
            <button className="btn main push" disabled={comment.busy}>{comment.busy && picked.files.length ? 'Uploading…' : 'Post comment'}</button>
          </div>
        </form>
      </section>

      {task.history.length > 0 && (
        <section><h3>History</h3><ul>{task.history.map((h) => <li className="small" key={h.id}><Avatar person={space.person(h.actor?.id) ?? h.actor ?? { name: 'Former member' }} size="s" /><span>{h.actor?.name ?? 'Former member'} {h.text.replace(/:$/, '')} <span className="muted">{ago(h.createdAt)}</span></span></li>)}</ul></section>
      )}
    </div>
  );
}

function Files({ task, path, run }: { task: TaskDetail; path: string; run: (send: Promise<unknown>) => Promise<void> }) {
  const space = useSpace();
  const { data: config } = useConfig();
  const { toast } = useUi();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const { manage, work } = task.may;

  const add = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    const limit = config?.maxUploadMb ?? 25;
    if (!files.length || busy) return;
    if (files.some((f) => f.size > limit * 1048576)) return toast(`Files can be up to ${limit} MB each.`);
    setBusy(true);
    for (const file of files) { const form = new FormData(); form.set('file', file); await run(api.post(`${path}/files`, form)); }
    setBusy(false);
    if (input.current) input.current.value = '';
  };
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); };
  return (
    <section>
      <h3>Files</h3>
      {task.attachments.map((f) => <FileRow key={f.id} file={f} onDelete={manage || f.uploaderId === space.me.id ? () => run(api.delete(`/workspaces/${space.id}/files/${f.id}`)) : undefined} />)}
      {work ? (
        <label className={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} style={{ marginTop: 6 }}>
          <Icon name="clip" /><span>{busy ? 'Uploading…' : 'Attach files'}</span><input ref={input} type="file" multiple className="sr" disabled={busy} onChange={(e) => void add(e.target.files)} />
        </label>
      ) : !task.attachments.length && <p className="muted">No files yet.</p>}
    </section>
  );
}
export function FileRow({ file, onDelete }: { file: FileInfo; onDelete?: () => void }) {
  const space = useSpace();
  return (
    <div className="filerow">
      <Icon name="file" /><a className="trunc" href={`/api/v1/workspaces/${space.id}/files/${file.id}`} download={file.fileName}>{file.fileName}</a><span className="small muted num">{fileSize(file.size)}</span>
      {onDelete && <button className="btn ghost icon push" aria-label={`Delete ${file.fileName}`} onClick={onDelete}><Icon name="trash" /></button>}
    </div>
  );
}
