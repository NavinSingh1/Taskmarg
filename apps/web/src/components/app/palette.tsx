'use client';
import { useRouter } from 'next/navigation';
import { type KeyboardEvent, useDeferredValue, useState } from 'react';
import { useSearch } from '@/hooks/queries';
import { type Space, projectHref } from '@/hooks/space';
import { api } from '@/lib/api';
import { Icon, type IconName } from '@/components/ui/icon';
import { useUi } from '@/components/ui/overlay';
import { messageHref } from '@/lib/chat';
import { NAV } from './rail';

interface Result { icon: IconName; name: string; kind: string; run: () => void }

export function Palette({ space, newTask, newProject }: { space: Space; newTask: () => void; newProject: () => void }) {
  const router = useRouter();
  const { close, fail } = useUi();
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const q = useDeferredValue(text.trim());
  const { data, isFetching } = useSearch(space.id, q);

  const go = (to: string) => () => { close(); router.push(to); };
  const message = async (userId: string) => { try { const { id } = await api.post<{ id: string }>(`/workspaces/${space.id}/channels/direct`, { userId }); go(`/app/chat/${id}`)(); } catch (e) { fail(e); } };
  const pages = [...NAV.filter((n) => !n.needs || space.can(n.needs)), { to: 'settings/profile', label: 'Settings', icon: 'gear' as const }].filter((n) => n.label.toLowerCase().includes(q.toLowerCase()));
  const found = q ? data : undefined;
  const results: Result[] = [
    ...(!q && space.managed.length ? [{ icon: 'plus' as const, name: 'New task', kind: '', run: () => { close(); newTask(); } }] : []),
    ...(!q && space.can('projects.create') ? [{ icon: 'folder' as const, name: 'New project', kind: '', run: () => { close(); newProject(); } }] : []),
    ...(found?.tasks ?? []).map((t) => ({ icon: 'check' as const, name: t.title, kind: t.code, run: () => { close(); space.act.open(t.id); } })),
    ...pages.map((n) => ({ icon: n.icon, name: n.label, kind: 'Page', run: go(`/app/${n.to}`) })),
    ...(q ? (found?.projects ?? []) : space.projects).map((p) => ({ icon: 'folder' as const, name: p.name, kind: 'Project', run: go(projectHref(p)) })),
    ...(found?.people ?? []).map((p) => ({ icon: 'chat' as const, name: p.name, kind: 'Message', run: () => void message(p.id) })),
    ...(found?.messages ?? []).map((m) => ({ icon: 'comment' as const, name: m.text, kind: m.author?.name ?? 'Former member', run: go(messageHref(m)) })),
  ];
  const chosen = Math.min(at, results.length - 1);
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = (chosen + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length; setAt(n); document.getElementById(`r${n}`)?.scrollIntoView({ block: 'nearest' }); }
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); results[chosen]?.run(); }
  };
  return (
    <>
      <input placeholder="Search tasks, projects, pages and messages" aria-label="Search" data-autofocus autoComplete="off" maxLength={100} value={text} onChange={(e) => { setText(e.target.value); setAt(0); }} onKeyDown={keys} role="combobox" aria-expanded aria-controls="results" aria-activedescendant={results.length ? `r${chosen}` : undefined} />
      <div className="res" id="results" role="listbox" aria-label="Results">
        {results.map((r, i) => <button key={`${r.kind}${r.name}${i}`} id={`r${i}`} role="option" aria-selected={i === chosen} tabIndex={-1} className={i === chosen ? 'on' : ''} onPointerMove={() => setAt(i)} onClick={r.run}><Icon name={r.icon} /><span className="trunc">{r.name}</span><span className="small muted push">{r.kind}</span></button>)}
        {!results.length && (isFetching ? <div className="empty">Searching…</div> : <div className="empty"><b>Nothing found</b>Try a shorter word or a task code such as {space.tasks[0]?.code ?? 'WEB-6'}.</div>)}
      </div>
    </>
  );
}
