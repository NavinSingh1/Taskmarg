'use client';
import { useQueryClient } from '@tanstack/react-query';
import { ROLE_LABEL } from '@trestle/shared';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { keys, useConfig, useMessages, usePins, useReads } from '@/hooks/queries';
import { useLive } from '@/hooks/live';
import { projectHref, useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import { setParams } from '@/lib/chat';
import { plural } from '@/lib/dates';
import type { Channel, Message } from '@/lib/types';
import { FloatMenu, MenuItem } from '@/components/ui/float-menu';
import { Icon } from '@/components/ui/icon';
import { useUi } from '@/components/ui/overlay';
import { ChannelIcon } from './chat';
import { Composer } from './composer';
import { MessageList } from './message-list';
import { type MessageActions, useMessageActions } from './message-row';
import { GroupDialog, SummaryDialog } from './room-dialogs';
import { useSend } from './use-send';

/** Pinned messages, folded into one line until opened. */
function Pins({ channel, act }: { channel: Channel; act: MessageActions }) {
  const { id: ws } = useSpace();
  const { data } = usePins(ws, channel.id);
  const [open, setOpen] = useState(false);
  const pins = data?.filter((m) => m.pinned) ?? [];
  if (!pins.length) return null;
  const words = (m: Message) => m.body || m.files[0]?.fileName;
  return (
    <div className="pins">
      <button type="button" className="pinbar" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="pin" /><b>{plural(pins.length, 'pinned message')}</b>{!open && <span className="trunc muted">{words(pins[0]!)}</span>}</button>
      {open && (
        <ul>
          {pins.map((m) => (
            <li key={m.id}>
              <button type="button" className="trunc" onClick={() => { setOpen(false); setParams({ thread: m.threadId, m: m.id }); }}><b>{m.author?.name ?? 'Former member'}</b> {words(m)}</button>
              {channel.canPost && <button type="button" className="btn ghost icon" aria-label="Unpin" title="Unpin" onClick={() => act.pin(m, false)}><Icon name="x" /></button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Room({ channel, small, find }: { channel: Channel; small: boolean; find: string | null }) {
  const space = useSpace();
  const { id: ws, person, project, people, me } = space;
  const { online, typing } = useLive();
  const client = useQueryClient();
  const { fail, modal, toast } = useUi();
  const { data: config } = useConfig();
  const query = useMessages(ws, channel.id);
  const reads = useReads(ws, channel.id);
  const act = useMessageActions(channel);
  const { send, sending } = useSend(channel);
  const [answering, setAnswering] = useState<Message | null>(null);
  // Opening the conversation marks it as read, so what was new is remembered here for the summary.
  const [missed] = useState({ since: channel.readAt, count: channel.unread });
  const field = useRef<HTMLTextAreaElement>(null);
  const path = `/workspaces/${ws}/channels/${channel.id}`;

  useEffect(() => {
    if (!channel.unread) return;
    const read = () => { if (document.visibilityState === 'visible') void api.post(`${path}/read`).then(() => client.invalidateQueries({ queryKey: keys.channels(ws) })).catch(() => {}); };
    read();
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
  }, [channel.unread, path, client, ws]);

  const run = async (work: Promise<unknown>, done?: string) => { try { await work; if (done) toast(done); await client.invalidateQueries({ queryKey: keys.channels(ws) }); return true; } catch (e) { fail(e); return false; } };
  const mute = () => run(api.put(`${path}/mute`, { muted: !channel.muted }), channel.muted ? `${channel.name} is no longer muted` : `${channel.name} is muted. Mentions still reach your inbox.`);
  const call = async () => { if (await run(api.post(`${path}/meeting`))) await client.invalidateQueries({ queryKey: keys.messages(ws, channel.id) }); };
  const summary = () => modal(<SummaryDialog ws={ws} channel={channel} since={missed.count ? missed.since ?? new Date(0).toISOString() : null} />);
  const reply = (m: Message) => { setAnswering(m); requestAnimationFrame(() => field.current?.focus()); };
  const seenBy = (at: string) => (reads.data ?? []).filter((r) => r.userId !== me.id && r.readAt >= at).flatMap((r) => person(r.userId)?.name ?? []);

  const p = project(channel.projectId);
  const other = person(channel.userId);
  const about = channel.type === 'DIRECT' ? `${other ? ROLE_LABEL[other.role] : 'Former member'}${other && online.has(other.id) ? ', online now' : ''}`
    : channel.type === 'GROUP' ? `Private group, ${plural(channel.memberIds.length, 'person')}`
    : channel.type === 'ANNOUNCEMENTS' ? 'Company news from managers, admins and founders' : p ? `${plural(p.team.length, 'person')} on this project` : `Everyone, ${plural(people.length, 'person')}`;
  return (
    <section className="room" aria-label={channel.name}>
      <header>
        {small && <Link className="btn ghost icon" href="/app/chat" aria-label="Back to conversations"><Icon name="left" /></Link>}
        <ChannelIcon channel={channel} />
        <div style={{ minWidth: 0 }}><b className="trunc" style={{ display: 'block' }}>{channel.name}</b><span className="small muted">{about}</span></div>
        <div className="row push roomtools">
          {config?.aiSummary && missed.count > 0 && <button type="button" className="btn hidem" onClick={summary}><Icon name="spark" />What did I miss?</button>}
          {p && <Link className="btn hidem" href={projectHref(p)}>Open board</Link>}
          {channel.canPost && <button type="button" className="btn ghost icon" aria-label="Start a video call" title="Start a video call" onClick={call}><Icon name="video" /></button>}
          <FloatMenu label="Conversation options" icon="dots" className="btn ghost icon">
            {(close) => {
              const pick = (go: () => unknown) => () => { close(); void go(); };
              return (
                <>
                  {config?.aiSummary && <MenuItem icon="spark" onClick={pick(summary)}>What did I miss?</MenuItem>}
                  <MenuItem icon={channel.muted ? 'horn' : 'mute'} onClick={pick(mute)}>{channel.muted ? 'Unmute' : 'Mute'}</MenuItem>
                  {channel.type === 'GROUP' && <MenuItem icon="people" onClick={pick(() => modal(<GroupDialog space={space} channel={channel} />))}>Group settings</MenuItem>}
                </>
              );
            }}
          </FloatMenu>
        </div>
      </header>
      <Pins channel={channel} act={act} />
      <MessageList query={query} channel={channel} act={act} sending={sending} find={find} onReply={channel.canPost ? reply : undefined} seenBy={seenBy} empty={<div className="empty"><b>No messages yet</b>{channel.canPost && 'Say hello to start the conversation.'}</div>} />
      <p className="typing small muted" aria-live="polite">{typing[channel.id] && <>{typing[channel.id]} is typing<span className="dots"><i /><i /><i /></span></>}</p>
      {channel.canPost ? (
        <Composer
          channel={channel} label={`Message ${channel.name}`} field={field} busy={!!sending} answering={answering} onCancelAnswer={() => setAnswering(null)}
          send={async (body, files) => { const to = answering; setAnswering(null); const ok = await send(body, files, to); if (!ok) setAnswering(to); return ok; }}
        />
      ) : <p className="compose locked"><Icon name="lock" />Only managers, admins and founders can post here.</p>}
    </section>
  );
}
