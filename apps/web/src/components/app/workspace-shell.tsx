'use client';
import { type Role, roleName } from '@trestle/shared';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useChannels, useMe, useNotices, useProjects, useTasks, useWorkspace } from '@/hooks/queries';
import { LiveProvider, useLive } from '@/hooks/live';
import { SpaceProvider, type Space, buildSpace } from '@/hooks/space';
import { useTaskActions } from '@/hooks/task-actions';
import { ApiError } from '@/lib/api';
import type { Me } from '@/lib/types';
import { Problem } from '@/components/ui/bits';
import { Dialog, useUi } from '@/components/ui/overlay';
import { ClockButton } from './clock';
import { useNewProject, useNewTask } from './dialogs';
import { Frame } from './frame';
import { Palette } from './palette';
import { Rail, lastWorkspace, rememberWorkspace, useDemoLogin } from './rail';
import { TaskPanel } from './task-panel';

/** Loads who I am, picks the workspace, and sends people without a login or workspace to the right page. */
export function WorkspaceShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const me = useMe();
  const [picked, setPicked] = useState<string | null>(null);
  const list = me.data?.workspaces;
  const wanted = picked ?? (typeof window === 'undefined' ? null : lastWorkspace());
  const ws = list?.find((w) => w.id === wanted) ?? list?.[0];
  const signedOut = me.error instanceof ApiError && me.error.status === 401;
  const homeless = !!list && !list.length;

  useEffect(() => {
    if (signedOut) router.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
    else if (homeless) router.replace('/welcome');
  }, [signedOut, homeless, router]);
  const onSwitch = useCallback((id: string) => { rememberWorkspace(id); setPicked(id); void me.refetch(); router.push('/app/home'); }, [me, router]);

  if (me.error && !signedOut) return <div className="p-8"><Problem error={me.error} retry={me.refetch} /></div>;
  if (!ws) return <Loading />;
  return <LiveProvider ws={ws.id} key={ws.id}><Loaded ws={ws.id} workspaces={list!} onSwitch={onSwitch}>{children}</Loaded></LiveProvider>;
}

const Loading = () => (
  <div className="shell" role="status" aria-label="Loading your workspace">
    <div className="rail">{[60, 90, 80, 85, 70, 75].map((w, i) => <span key={i} className="sk" style={{ height: 26, width: `${w}%` }} />)}</div>
    <div className="content"><div className="bar"><span className="sk" style={{ height: 38, width: 320 }} /></div><div className="page grid gap-5"><span className="sk" style={{ height: 40, width: 280 }} /><span className="sk" style={{ height: 320 }} /><span className="sk" style={{ height: 220 }} /></div></div>
  </div>
);

function Loaded({ ws, workspaces, onSwitch, children }: { ws: string; workspaces: Me['workspaces']; onSwitch: (id: string) => void; children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const open = useCallback((id: string) => {
    const next = new URLSearchParams(location.search);
    const had = next.has('task');
    next.set('task', id);
    history[had ? 'replaceState' : 'pushState'](null, '', `${location.pathname}?${next}`);
  }, []);
  const close = useCallback(() => {
    const next = new URLSearchParams(location.search);
    next.delete('task');
    history.replaceState(null, '', `${location.pathname}${next.size ? `?${next}` : ''}`);
  }, []);
  const act = useTaskActions(ws, open);
  const detail = useWorkspace(ws);
  const projects = useProjects(ws);
  const tasks = useTasks(ws);
  const space = useMemo(() => (detail.data && projects.data && tasks.data ? buildSpace(detail.data, projects.data, tasks.data, act) : null), [detail.data, projects.data, tasks.data, act]);

  const error = detail.error ?? projects.error ?? tasks.error;
  if (!space) return error ? <div className="p-8"><Problem error={error} retry={() => { void detail.refetch(); void projects.refetch(); void tasks.refetch(); }} /></div> : <Loading />;
  const taskId = params.get('task');
  return (
    <SpaceProvider value={space}>
      <Screen space={space} path={pathname.split('/').slice(2)} workspaces={workspaces} onSwitch={onSwitch}>{children}</Screen>
      {taskId && <TaskPanel id={taskId} onClose={close} />}
    </SpaceProvider>
  );
}

function Screen({ space, path, workspaces, onSwitch, children }: { space: Space; path: string[]; workspaces: Me['workspaces']; onSwitch: (id: string) => void; children: ReactNode }) {
  const router = useRouter();
  const { modal, toast } = useUi();
  const { connected } = useLive();
  const demoLogin = useDemoLogin();
  const newTask = useNewTask();
  const newProject = useNewProject();
  const [menu, setMenu] = useState(false);
  const channels = useChannels(space.id);
  const notices = useNotices(space.id, 'unread', 1);
  const root = useRef<HTMLDivElement>(null);
  const inChat = path[0] === 'chat';
  // Only a move to another page replays the entrance. Switching a conversation, a project view or a settings section
  // changes just that part of the page, so everything around it stays still.
  const where = path[0] === 'projects' && path[1] ? `projects/${path[1]}` : (path[0] ?? '');
  const counts = { inbox: notices.data?.unread ?? 0, chat: channels.data?.reduce((n, c) => n + (c.muted ? 0 : c.unread), 0) ?? 0 };

  // The page settles into place after each move to another page, not after each change.
  useEffect(() => {
    const c = root.current!.classList;
    c.add('enter');
    const timer = setTimeout(() => c.remove('enter'), 1900);
    return () => { clearTimeout(timer); c.remove('enter'); };
  }, [where]);
  const [seenPath, setSeenPath] = useState(where);
  if (seenPath !== where) { setSeenPath(where); setMenu(false); }

  const search = useCallback(() => modal(<Palette space={space} newTask={() => newTask()} newProject={newProject} />, { bare: true }), [modal, space, newTask, newProject]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search(); } };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [search]);

  const had = useRef<number | null>(null);
  const loaded = !!channels.data;
  useEffect(() => {
    if (!loaded) return;
    if (had.current !== null && counts.chat > had.current && !inChat) toast('New chat message');
    had.current = counts.chat;
  }, [loaded, counts.chat, inChat, toast]);

  const onRole = async (role: Role) => { if (await demoLogin(role)) { router.push('/app/home'); toast(`Viewing the demo as ${roleName(role)}`); } };
  const rail = { path, counts, workspaces, onSwitch, onRole };
  return (
    <div ref={root}>
      <Frame rail={rail} onSearch={search} onMenu={() => setMenu(true)} clock={<ClockButton />} banner={!connected && <p className="offline" role="status">Live updates are paused. Trying to reconnect.</p>}>{children}</Frame>
      {/* A link to the page that is already open does not change the path, so every link closes the menu itself. */}
      {menu && <Dialog id="drawer" className="navmenu" label="Menu" onClose={() => setMenu(false)}><div onClick={(e) => { if ((e.target as Element).closest('a')) setMenu(false); }}><Rail {...rail} onClose={() => setMenu(false)} /></div></Dialog>}
    </div>
  );
}
