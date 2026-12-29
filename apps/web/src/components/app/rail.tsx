'use client';
import { useQueryClient } from '@tanstack/react-query';
import { type Capability, ROLES, ROLE_LABEL, type Role } from '@trestle/shared';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { projectHref, useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import type { Me } from '@/lib/types';
import { Avatar, Brand, KeyBox, RoleTag } from '@/components/ui/bits';
import { Flip } from '@/components/ui/flip';
import { Icon, type IconName } from '@/components/ui/icon';
import { useUi } from '@/components/ui/overlay';
import { useNewProject, useNewWorkspace } from './dialogs';

export const NAV: { to: string; label: string; icon: IconName; needs?: Capability }[] = [
  { to: 'home', label: 'Home', icon: 'home' },
  { to: 'tasks', label: 'My Tasks', icon: 'check' },
  { to: 'inbox', label: 'Inbox', icon: 'inbox' },
  { to: 'chat', label: 'Chat', icon: 'chat' },
  { to: 'projects', label: 'Projects', icon: 'folder' },
  { to: 'attendance', label: 'Attendance', icon: 'clock' },
  { to: 'workload', label: 'Workload', icon: 'people', needs: 'workload' },
  { to: 'reports', label: 'Reports', icon: 'chart', needs: 'reports' },
];

export interface RailProps { path: string[]; counts: { inbox: number; chat: number }; workspaces: Me['workspaces']; onSwitch: (id: string) => void; onRole?: (role: Role) => void; onClose?: () => void }

function WorkspaceMenu({ workspaces, onSwitch }: Pick<RailProps, 'workspaces' | 'onSwitch'>) {
  const { id, name, can } = useSpace();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const newWorkspace = useNewWorkspace(onSwitch);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', away); };
  }, [open]);
  return (
    <div className="wsbox" ref={box}>
      <button className="ws" aria-expanded={open} onClick={() => setOpen(!open)}><i>{name[0]?.toUpperCase() ?? 'W'}</i><span className="trunc">{name}</span><span className="push muted"><Icon name="swap" /></span></button>
      {open && (
        <div className="menu">
          {workspaces.filter((w) => w.id !== id).map((w) => <button key={w.id} onClick={() => { setOpen(false); onSwitch(w.id); }}><span className="trunc">{w.name}</span></button>)}
          {can('workspace.manage') && <Link href="/app/settings/workspace" onClick={() => setOpen(false)}><Icon name="gear" />Organization settings</Link>}
          <Link href="/app/settings/members" onClick={() => setOpen(false)}><Icon name="people" />Members</Link>
          <button onClick={() => { setOpen(false); newWorkspace(); }}><Icon name="plus" />New organization</button>
        </div>
      )}
    </div>
  );
}

export function Rail({ path, counts, workspaces, onSwitch, onRole, onClose }: RailProps) {
  const { projects, can, me, role, isDemo } = useSpace();
  const newProject = useNewProject();
  const at = path[0];
  const count = (to: string) => (to === 'inbox' ? counts.inbox : to === 'chat' ? counts.chat : 0);
  return (
    <div className="rail">
      <div className="row">
        <Link href="/app/home" style={{ padding: '2px 4px' }} aria-label="Taskmarg, home"><Brand /></Link>
        {onClose && <button className="btn ghost icon push" onClick={onClose} aria-label="Close menu"><Icon name="x" /></button>}
      </div>
      <WorkspaceMenu workspaces={workspaces} onSwitch={onSwitch} />
      <Flip>
        <nav className="mainnav" aria-label="Main">
          {NAV.filter((n) => !n.needs || can(n.needs)).map((n) => (
            <Link key={n.to} href={`/app/${n.to}`} aria-current={at === n.to && !path[1] ? 'page' : at === n.to && n.to === 'chat' ? 'page' : undefined}>
              {at === n.to && (!path[1] || n.to === 'chat') && <i className="mark" data-flip="mark" />}<Icon name={n.icon} />{n.label}{count(n.to) > 0 && <span className="count" aria-label={`${count(n.to)} new`}>{count(n.to)}</span>}
            </Link>
          ))}
        </nav>
      </Flip>
      <div>
        <div className="railhead"><span>Projects</span>{can('projects.create') && <button onClick={newProject} aria-label="New project"><Icon name="plus" /></button>}</div>
        <nav className="projnav" aria-label="Projects">
          {projects.map((p) => <Link key={p.id} href={projectHref(p)} aria-current={at === 'projects' && path[1] === p.key ? 'page' : undefined}><KeyBox project={p} small /><span className="trunc">{p.name}</span>{p.isPrivate && <span className="push" title="Private"><Icon name="lock" /></span>}</Link>)}
        </nav>
      </div>
      <div className="whoami">
        {isDemo ? (
          <label className="field"><span className="small">Try a role</span><select className="in" value={role} onChange={(e) => onRole?.(e.target.value as Role)}>{[...ROLES].reverse().map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></label>
        ) : (
          <Link className="row" href="/app/settings/profile"><Avatar person={me} /><span style={{ minWidth: 0 }}><b className="trunc" style={{ display: 'block' }}>{me.name}</b><RoleTag role={role} /></span></Link>
        )}
      </div>
      <nav aria-label="Account"><Link href="/app/settings/profile" aria-current={at === 'settings' ? 'page' : undefined}><Icon name="gear" />Settings</Link></nav>
    </div>
  );
}

/** Opens the shared demo company as one of the six roles. */
export function useDemoLogin() {
  const client = useQueryClient();
  const { fail } = useUi();
  return async (role: Role) => {
    try {
      const { workspaceId } = await api.post<{ workspaceId: string }>('/demo/login', { role });
      rememberWorkspace(workspaceId);
      await client.resetQueries({ predicate: (q) => q.queryKey[0] !== 'config' });
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  };
}
const KEY = 'taskmarg.workspace';
export const rememberWorkspace = (id: string) => { try { localStorage.setItem(KEY, id); } catch { /* storage may be blocked; the first workspace opens instead */ } };
export const lastWorkspace = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
