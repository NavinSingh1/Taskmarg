'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { keys, useNotices } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { useTitle } from '@/hooks/title';
import { api } from '@/lib/api';
import { ago } from '@/lib/dates';
import type { Notice } from '@/lib/types';
import { Avatar, Empty, PageHead, Problem, Skeleton } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { useUi } from '@/components/ui/overlay';

export default function InboxPage() {
  useTitle('Inbox');
  const { id, person, act } = useSpace();
  const router = useRouter();
  const client = useQueryClient();
  const { fail } = useUi();
  const [show, setShow] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useNotices(id, show, page);

  const read = async (ids?: string[]) => { try { await api.post(`/workspaces/${id}/notifications/read`, ids ? { ids } : {}); await client.invalidateQueries({ queryKey: keys.notices(id) }); } catch (e) { fail(e); } };
  const open = (n: Notice) => {
    if (!n.read) void read([n.id]);
    if (n.channelId) router.push(`/app/chat/${n.channelId}`);
    else if (n.taskId) act.open(n.taskId);
  };
  return (
    <>
      <PageHead title="Inbox" actions={!!data?.unread && <button className="btn" onClick={() => read()}>Mark all as read</button>}>Mentions, comments and tasks that involve you.</PageHead>
      <div className="tabs" role="tablist" aria-label="Show">{([['all', 'All'], ['unread', `Unread (${data?.unread ?? 0})`]] as const).map(([k, label]) => <button key={k} role="tab" aria-selected={show === k} onClick={() => { setShow(k); setPage(1); }}>{label}</button>)}</div>
      {error ? <Problem error={error} retry={refetch} /> : !data ? <Skeleton /> : (
        <section className="panel">
          {data.items.map((n) => (
            <button key={n.id} className="line" style={{ width: '100%' }} onClick={() => open(n)}>
              <Avatar person={person(n.actor?.id) ?? n.actor ?? { name: 'Taskmarg' }} />
              <div><b>{n.actor?.name}</b> {n.text}<br /><span className="small muted">{ago(n.createdAt)}</span></div>
              {!n.read && <span className="tag" style={{ '--c': '#CF1F36' } as React.CSSProperties}>New</span>}
            </button>
          ))}
          {!data.items.length && <Empty title={show === 'unread' ? 'Nothing unread' : 'Nothing here yet'}>New mentions and comments will appear here.</Empty>}
          {data.pages > 1 && <div className="pages small"><button className="btn icon push" aria-label="Newer" disabled={page === 1} onClick={() => setPage(page - 1)}><Icon name="left" /></button><span className="num">Page {data.page} of {data.pages}</span><button className="btn icon" aria-label="Older" disabled={page >= data.pages} onClick={() => setPage(page + 1)}><Icon name="right" /></button></div>}
        </section>
      )}
    </>
  );
}
