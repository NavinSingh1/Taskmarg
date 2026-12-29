'use client';
import { useQueryClient } from '@tanstack/react-query';
import { REACTIONS } from '@trestle/shared';
import { type KeyboardEvent, useMemo, useState } from 'react';
import { keys } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import { namesOf, patchMessage, setParams, toggleReaction } from '@/lib/chat';
import { clock } from '@/lib/dates';
import type { Channel, Message, SentFile, Task } from '@/lib/types';
import { useNewTask } from '@/components/app/dialogs';
import { SentFiles } from '@/components/ui/attach';
import { Avatar } from '@/components/ui/bits';
import { FloatMenu, MenuItem } from '@/components/ui/float-menu';
import { Icon } from '@/components/ui/icon';
import { useUi } from '@/components/ui/overlay';
import { MessageText } from './message-text';

/** What can be done with a message. Each one sends the change and then loads the newest version. */
export function useMessageActions(channel: Channel) {
  const { id: ws, me } = useSpace();
  const client = useQueryClient();
  const { fail } = useUi();
  const newTask = useNewTask();
  return useMemo(() => {
    const key = keys.messages(ws, channel.id);
    const path = `/workspaces/${ws}/channels/${channel.id}/messages`;
    const run = async (send: Promise<unknown>) => {
      try { await send; return true; } catch (e) { fail(e); return false; } finally { await client.invalidateQueries({ queryKey: key }); }
    };
    /** Shows the change at once, before the server has answered. */
    const now = async (id: string, change: (m: Message) => Message) => {
      await client.cancelQueries({ queryKey: key });
      client.setQueriesData({ queryKey: key }, (data) => patchMessage(data as Parameters<typeof patchMessage>[0], id, change));
    };
    return {
      react: async (m: Message, emoji: string) => { await now(m.id, (x) => toggleReaction(x, emoji, me.id)); return run(api.post(`${path}/${m.id}/reactions`, { emoji })); },
      pin: async (m: Message, pinned: boolean) => { await now(m.id, (x) => ({ ...x, pinned })); return run(api.put(`${path}/${m.id}/pin`, { pinned })); },
      edit: (m: Message, body: string) => run(api.patch(`${path}/${m.id}`, { body })),
      remove: (m: Message) => run(api.delete(`${path}/${m.id}`)),
      task: (m: Message) => {
        const line = m.body.split('\n')[0]!.trim();
        newTask({
          projectId: channel.projectId ?? undefined, title: line.slice(0, 200), description: m.body.length > line.slice(0, 200).length ? m.body : '',
          after: (task: Task) => api.put(`${path}/${m.id}/task`, { taskId: task.id }),
        });
      },
    };
  }, [ws, channel.id, channel.projectId, client, fail, me.id, newTask]);
}
export type MessageActions = ReturnType<typeof useMessageActions>;

function Editor({ message, done, save }: { message: Message; done: () => void; save: (body: string) => Promise<boolean> }) {
  const [text, setText] = useState(message.body);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const body = text.trim();
    if (body === message.body) return done();
    setBusy(true);
    if (await save(body)) done(); else setBusy(false);
  };
  const keyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); done(); }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !matchMedia('(hover: none)').matches) { e.preventDefault(); void submit(); }
  };
  return (
    <form className="editor" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <textarea className="in" aria-label="Edit message" maxLength={4000} autoFocus value={text} onFocus={(e) => e.target.setSelectionRange(text.length, text.length)} onChange={(e) => setText(e.target.value)} onKeyDown={keyDown} />
      <div className="row"><button type="button" className="btn push" onClick={done}>Cancel</button><button className="btn main" disabled={busy || (!text.trim() && !message.files.length)}>Save</button></div>
    </form>
  );
}

export function MessageRow({ message: m, joined, channel, act, onReply, onJump, inThread, seen }: {
  message: Message; joined: boolean; channel: Channel; act: MessageActions; inThread?: boolean;
  onReply?: (m: Message) => void; onJump: (id: string) => void;
  /** Names of the people who have read up to here. Only given for my latest message. */
  seen?: string[];
}) {
  const { id: ws, me, person, task, can, managed, act: tasks } = useSpace();
  const [editing, setEditing] = useState(false);
  const mine = m.author?.id === me.id;
  const pending = m.id === 'sending';
  const active = !m.removed && !pending;
  const made = task(m.taskId);
  const href = (f: SentFile, inline?: boolean) => `/api/v1/workspaces/${ws}/channels/${channel.id}/files/${f.id}${inline ? '?inline=1' : ''}`;
  const nameOf = (id: string) => (id === me.id ? 'You' : (person(id)?.name ?? 'Former member'));
  const who = m.author?.name ?? 'Former member';
  return (
    <div className={`msg ${mine ? 'me' : ''} ${joined ? 'join' : ''} ${pending ? 'fresh' : ''} ${editing ? 'editing' : ''}`} data-message={m.id}>
      {!mine && (joined ? <span className="gapav" /> : <Avatar person={person(m.author?.id) ?? m.author ?? { name: 'Former member' }} />)}
      <div>
        {!joined && <p className="small"><b>{mine ? 'You' : who}</b> <span className="muted">{clock(m.createdAt)}</span></p>}
        {editing ? <Editor message={m} done={() => setEditing(false)} save={(body) => act.edit(m, body)} /> : (m.removed || m.body || m.replyTo) && (
          <div className="bubble" style={{ whiteSpace: 'pre-wrap' }}>
            {m.replyTo && !m.removed && <button type="button" className="quote" onClick={() => onJump(m.replyTo!.id)}><b>{m.replyTo.author?.name ?? 'Former member'}</b><span>{m.replyTo.text}</span></button>}
            {m.removed ? <i className="muted">Message removed</i> : <MessageText text={m.body} />}
          </div>
        )}
        {!m.removed && <SentFiles files={m.files} href={href} />}
        {active && (m.edited || m.pinned) && <p className="mnote small muted">{m.pinned && <span><Icon name="pin" />Pinned</span>}{m.edited && <span>Edited</span>}</p>}
        {active && made && <p className="mnote"><button type="button" className="tlink" onClick={() => tasks.open(made.id)}><Icon name="check" />{made.code} {made.title}</button></p>}
        {active && m.reactions.length > 0 && (
          <div className="reacts">
            {m.reactions.map((r) => <button type="button" key={r.emoji} aria-pressed={r.userIds.includes(me.id)} aria-label={`${r.emoji} ${namesOf(r.userIds.map(nameOf))}`} title={namesOf(r.userIds.map(nameOf), 12)} onClick={() => act.react(m, r.emoji)}>{r.emoji}<span className="num">{r.userIds.length}</span></button>)}
          </div>
        )}
        {!inThread && m.replies > 0 && <button type="button" className="threadlink" onClick={() => setParams({ thread: m.id })}><Icon name="comment" />{m.replies === 1 ? '1 reply' : `${m.replies} replies`}</button>}
        {seen && seen.length > 0 && <p className="mnote small muted" title={seen.join(', ')}>{channel.type === 'DIRECT' ? 'Seen' : `Seen by ${namesOf(seen)}`}</p>}
      </div>
      {active && !editing && (
        <div className="mtools">
          {!inThread && onReply && <button type="button" className="mdel wide" aria-label={`Reply to ${mine ? 'yourself' : who}`} title="Reply" onClick={() => onReply(m)}><Icon name="reply" /></button>}
          <FloatMenu label="More for this message" icon="dots" className="mdel">
            {(close) => {
              const pick = (run: () => unknown) => () => { close(); void run(); };
              return (
                <>
                  <div className="quick">{REACTIONS.map((e) => <button type="button" role="menuitem" key={e} aria-label={`React with ${e}`} onClick={pick(() => act.react(m, e))}>{e}</button>)}</div>
                  {onReply && !inThread && <MenuItem icon="reply" onClick={pick(() => onReply(m))}>Reply</MenuItem>}
                  {channel.canPost && !inThread && <MenuItem icon="comment" onClick={pick(() => setParams({ thread: m.id }))}>Reply in a thread</MenuItem>}
                  {mine && channel.canPost && <MenuItem icon="edit" onClick={pick(() => setEditing(true))}>Edit</MenuItem>}
                  {channel.canPost && <MenuItem icon="pin" onClick={pick(() => act.pin(m, !m.pinned))}>{m.pinned ? 'Unpin' : 'Pin'}</MenuItem>}
                  {managed.length > 0 && !made && <MenuItem icon="check" onClick={pick(() => act.task(m))}>Make a task</MenuItem>}
                </>
              );
            }}
          </FloatMenu>
          {(mine || (can('messages.moderate') && channel.type !== 'DIRECT')) && <button type="button" className="mdel" aria-label="Remove message" title="Remove message" onClick={() => act.remove(m)}><Icon name="trash" /></button>}
        </div>
      )}
    </div>
  );
}
