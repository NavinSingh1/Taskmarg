'use client';
import { Fragment, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { useMessages } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { setParams } from '@/lib/chat';
import { dayHeading, plural } from '@/lib/dates';
import type { Channel, Message } from '@/lib/types';
import { Problem } from '@/components/ui/bits';
import { useUi } from '@/components/ui/overlay';
import { type MessageActions, MessageRow } from './message-row';

const JOIN = 5 * 60_000; // messages by one person within five minutes read as one
const FAR = 20; // pages of older messages to look through for a message

/** A message on its way to the server. */
export interface Sending { body: string; at: string; count: number; answering?: Message | null }

/** The messages of a conversation or a thread, with days between them. Stays at the newest one unless the person scrolled up to read. */
export function MessageList({ query, channel, act, sending, find, onReply, seenBy, top, empty, inThread }: {
  query: ReturnType<typeof useMessages>; channel: Channel; act: MessageActions; sending: Sending | null; inThread?: boolean;
  /** A message to scroll to, from the address. */
  find: string | null;
  onReply?: (m: Message) => void; seenBy?: (at: string) => string[]; top?: ReactNode; empty: ReactNode;
}) {
  const { me } = useSpace();
  const { toast } = useUi();
  const box = useRef<HTMLDivElement>(null);
  const messages = useMemo(() => query.data?.pages.slice().reverse().flatMap((p) => p.items) ?? [], [query.data]);
  const list: Message[] = sending ? [...messages, {
    id: 'sending', author: me, body: sending.body || (sending.count ? `Sending ${plural(sending.count, 'file')}…` : ''), removed: false, files: [], createdAt: sending.at, edited: false, pinned: false, taskId: null, threadId: null, replies: 0, reactions: [],
    replyTo: sending.answering ? { id: sending.answering.id, author: sending.answering.author, text: sending.answering.body } : null,
  }] : messages;
  const lastMine = messages.findLast((m) => m.author?.id === me.id && !m.removed)?.id;

  const atEnd = useRef(true);
  const oldest = useRef<{ id?: string; height: number }>({ height: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (oldest.current.id && messages[0] && oldest.current.id !== messages[0].id && !atEnd.current) el.scrollTop += el.scrollHeight - oldest.current.height;
    else if (atEnd.current || sending) { el.scrollTop = el.scrollHeight; atEnd.current = true; }
    oldest.current = { id: messages[0]?.id, height: el.scrollHeight };
  }, [messages, sending]);

  // The newest query is kept in a ref, so a jump that loads older pages always continues from the latest one.
  const latest = useRef(query);
  useEffect(() => { latest.current = query; });
  const jump = useCallback(async (id: string) => {
    const row = () => box.current?.querySelector<HTMLElement>(`[data-message="${CSS.escape(id)}"]`) ?? null;
    const pause = () => new Promise((r) => setTimeout(r, 40));
    let el = row();
    for (let i = 0; !el && i < FAR && latest.current.hasNextPage; i++) {
      atEnd.current = false;
      await latest.current.fetchNextPage();
      await pause();
      el = row();
    }
    if (!el) return toast('That message is too far back to show, or it is no longer here.');
    atEnd.current = false;
    el.scrollIntoView({ block: 'center' });
    el.classList.add('found');
    setTimeout(() => el.classList.remove('found'), 2200);
  }, [toast]);

  const ready = !!query.data;
  useEffect(() => {
    if (!find || !ready) return;
    setParams({ m: null }, 'replace');
    void jump(find);
  }, [find, ready, jump]);

  return (
    <div className="msgs" role="log" aria-live="polite" tabIndex={0} aria-label={inThread ? 'Thread messages' : 'Messages'} ref={box} onLoadCapture={() => { if (atEnd.current && box.current) box.current.scrollTop = box.current.scrollHeight; }} onScroll={(e) => { const el = e.currentTarget; atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}>
      {query.error ? <Problem error={query.error} retry={query.refetch} /> : query.isPending ? <div className="grid gap-4" role="status" aria-label="Loading">{[50, 65, 40, 58].map((w, i) => <span key={i} className="sk" style={{ height: 40, width: `${w}%` }} />)}</div> : (
        <>
          {top}
          {query.hasNextPage && <div className="grid justify-items-center"><button className="btn" onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>Show older messages</button></div>}
          {!list.length && empty}
          {list.map((m, i) => {
            const before = list[i - 1];
            const day = dayHeading(m.createdAt);
            const newDay = !before || dayHeading(before.createdAt) !== day;
            const joined = !newDay && before.author?.id === m.author?.id && new Date(m.createdAt).getTime() - new Date(before.createdAt).getTime() < JOIN;
            return (
              <Fragment key={m.id}>
                {newDay && <div className="dsep"><span>{day}</span></div>}
                <MessageRow message={m} joined={joined} channel={channel} act={act} onReply={onReply} onJump={jump} inThread={inThread} seen={m.id === lastMine ? seenBy?.(m.createdAt) : undefined} />
              </Fragment>
            );
          })}
        </>
      )}
    </div>
  );
}
