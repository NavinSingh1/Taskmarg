'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useDeferredValue, useState } from 'react';
import { keys, useChannels, useSearch } from '@/hooks/queries';
import { useLive } from '@/hooks/live';
import { useOnePane } from '@/hooks/screen';
import { useSpace } from '@/hooks/space';
import { useTitle } from '@/hooks/title';
import { api } from '@/lib/api';
import { messageHref } from '@/lib/chat';
import { ago } from '@/lib/dates';
import type { Channel, Message } from '@/lib/types';
import { Avatar, KeyBox, Problem, Skeleton } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { useUi } from '@/components/ui/overlay';
import { Room } from './room';
import { GroupDialog } from './room-dialogs';
import { Thread } from './thread';

export function ChannelIcon({ channel }: { channel: Channel }) {
  const { person, project } = useSpace();
  const { online } = useLive();
  const p = project(channel.projectId);
  if (channel.type === 'DIRECT') return <span className={`pres ${channel.userId && online.has(channel.userId) ? 'on' : ''}`}><Avatar person={person(channel.userId) ?? { name: channel.name }} size="s" /></span>;
  if (channel.type === 'GROUP') return <span className="hash"><Icon name="people" /></span>;
  return p ? <KeyBox project={p} small /> : <span className="hash"><Icon name={channel.type === 'GENERAL' ? 'chat' : 'horn'} /></span>;
}

/** Messages that contain some words, from every conversation this person can open. */
function FoundMessages({ q, channels }: { q: string; channels: Channel[] }) {
  const { id } = useSpace();
  const { data, isFetching, error } = useSearch(id, q);
  if (error) return <p className="small muted foundnote">The search did not work. Try again.</p>;
  if (!data?.messages.length) return <p className="small muted foundnote" role="status">{isFetching ? 'Searching…' : 'No messages with those words.'}</p>;
  return <>{data.messages.map((m) => <Link key={m.id} className="foundmsg" href={messageHref(m)} scroll={false}><span className="small"><b>{m.author?.name ?? 'Former member'}</b> <span className="muted">in {channels.find((c) => c.id === m.channelId)?.name ?? 'chat'}, {ago(m.createdAt)}</span></span><span>{m.text}</span></Link>)}</>;
}

export function Chat({ channelId }: { channelId?: string }) {
  useTitle('Chat');
  const space = useSpace();
  const { id, people, me } = space;
  const params = useSearchParams();
  const [words, setWords] = useState('');
  const q = useDeferredValue(words.trim());
  const { online } = useLive();
  const small = useOnePane();
  const router = useRouter();
  const client = useQueryClient();
  const { fail, modal } = useUi();
  const { data, error, refetch } = useChannels(id);
  if (error) return <Problem error={error} retry={refetch} />;
  if (!data) return <Skeleton rows={9} />;

  const open = data.find((c) => c.id === channelId) ?? (small || channelId ? undefined : data.find((c) => c.type === 'GENERAL'));
  const direct = data.filter((c) => c.type === 'DIRECT').sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
  const thread = params.get('thread');
  const find = params.get('m');
  const strangers = people.filter((p) => p.id !== me.id && !direct.some((c) => c.userId === p.id));
  const start = async (userId: string) => { try { const c = await api.post<{ id: string }>(`/workspaces/${id}/channels/direct`, { userId }); await client.invalidateQueries({ queryKey: ['ws', id, 'channels'] }); router.push(`/app/chat/${c.id}`); } catch (e) { fail(e); } };
  // Load a conversation's messages as soon as the pointer or focus reaches it, so opening it shows them at once.
  const warm = (c: Channel) => void client.prefetchInfiniteQuery({ queryKey: keys.messages(id, c.id), queryFn: () => api.get<{ items: Message[]; more: boolean }>(`/workspaces/${id}/channels/${c.id}/messages`), initialPageParam: '', getNextPageParam: (last) => (last.more ? last.items[0]?.id : undefined) });
  const item = (c: Channel) => <Link key={c.id} href={`/app/chat/${c.id}`} scroll={false} onPointerEnter={() => warm(c)} onFocus={() => warm(c)} aria-current={c === open ? 'page' : undefined}><ChannelIcon channel={c} /><span className="trunc">{c.name}</span>{c.muted && <span className="mutedicon" role="img" aria-label="Muted"><Icon name="mute" /></span>}{c.unread > 0 && c !== open && <span className={`count ${c.muted ? 'quiet' : ''}`} aria-label={`${c.unread} new`}>{c.unread}</span>}</Link>;
  return (
    <div className={`chat ${small ? 'onepane' : ''} ${open && thread ? 'withthread' : ''}`}>
      {!(small && (open || channelId)) && (
        <nav className="clist" aria-label="Conversations">
          <h1>Chat</h1>
          <input className="in chatsearch" type="search" placeholder="Search messages" aria-label="Search messages" maxLength={100} value={words} onChange={(e) => setWords(e.target.value)} />
          {q.length > 1 ? <FoundMessages q={q} channels={data} /> : <>
          <h2>Channels</h2>{data.filter((c) => c.type !== 'DIRECT' && c.type !== 'GROUP').map(item)}
          <h2 className="withadd">Groups<button type="button" aria-label="New group" title="New group" onClick={() => modal(<GroupDialog space={space} />)}><Icon name="plus" /></button></h2>{data.filter((c) => c.type === 'GROUP').map(item)}
          <h2>People</h2>{direct.map(item)}
          {strangers.map((p) => <a key={p.id} href="#" onClick={(e) => { e.preventDefault(); void start(p.id); }}><span className={`pres ${online.has(p.id) ? 'on' : ''}`}><Avatar person={p} size="s" /></span><span className="trunc">{p.name}</span></a>)}
          {!direct.length && !strangers.length && <p className="small muted" style={{ padding: '4px 10px' }}>Invite teammates in Settings to message them here.</p>}
          </>}
        </nav>
      )}
      {open ? <Room key={open.id} channel={open} small={small} find={thread ? null : find} /> : channelId && <div className="empty"><b>This conversation is not available</b><Link className="btn main" href="/app/chat">All conversations</Link></div>}
      {open && thread && <Thread key={thread} channel={open} rootId={thread} find={find} />}
    </div>
  );
}
