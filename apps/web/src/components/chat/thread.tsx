'use client';
import { useEffect, useRef } from 'react';
import { useMessage, useMessages } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { setParams } from '@/lib/chat';
import type { Channel } from '@/lib/types';
import { Problem } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { Composer } from './composer';
import { MessageList } from './message-list';
import { MessageRow, useMessageActions } from './message-row';
import { useSend } from './use-send';

/** The side conversation under one message. */
export function Thread({ channel, rootId, find }: { channel: Channel; rootId: string; find: string | null }) {
  const { id: ws } = useSpace();
  const root = useMessage(ws, channel.id, rootId);
  const query = useMessages(ws, channel.id, rootId);
  const act = useMessageActions(channel);
  const { send, sending } = useSend(channel, rootId);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (matchMedia('(hover: hover)').matches) field.current?.focus({ preventScroll: true }); }, []);
  return (
    <section className="room side" aria-label="Thread">
      <header>
        <span className="hash"><Icon name="comment" /></span>
        <div style={{ minWidth: 0 }}><b>Thread</b><span className="small muted trunc" style={{ display: 'block' }}>{channel.name}</span></div>
        <button type="button" className="btn ghost icon push" aria-label="Close thread" onClick={() => setParams({ thread: null })}><Icon name="x" /></button>
      </header>
      {root.error ? <div className="msgs"><Problem error={root.error} retry={root.refetch} /></div> : (
        <MessageList
          query={query} channel={channel} act={act} sending={sending} find={find === rootId ? null : find} inThread
          top={root.data && <div className="rootmsg"><MessageRow message={root.data} joined={false} channel={channel} act={act} onJump={() => {}} inThread /></div>}
          empty={<p className="small muted" style={{ padding: '14px 0' }}>No replies yet. Replies here stay out of the main conversation.</p>}
        />
      )}
      {channel.canPost ? <Composer channel={channel} label="Reply in this thread" field={field} busy={!!sending} send={send} /> : <p className="compose locked"><Icon name="lock" />Only managers, admins and founders can post here.</p>}
    </section>
  );
}
