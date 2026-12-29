'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useSpace } from '@/hooks/space';
import { authApi } from '@/lib/api';
import { switchTheme } from '@/lib/motion';
import { Avatar, RoleTag } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { useUi } from '@/components/ui/overlay';

/** The avatar at the top right. Opens a menu with account pages, the theme switch and Log out. */
export function ProfileMenu({ className = '' }: { className?: string }) {
  const { me, role, can } = useSpace();
  const { fail } = useUi();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', away); };
  }, [open]);
  const close = () => setOpen(false);
  const logOut = async () => { try { await authApi.logOut(); location.assign('/'); } catch (e) { fail(e); } }; // a full load, so nothing private stays in memory
  return (
    <div className={`profbox ${className}`} ref={box}>
      <button className="profbtn" aria-label="Your account" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Avatar person={me} /></button>
      {open && (
        <div className="menu profmenu" role="menu">
          <div className="profhead"><Avatar person={me} size="l" /><div style={{ minWidth: 0 }}><b className="trunc" style={{ display: 'block' }}>{me.name}</b>{me.email && <span className="small muted trunc" style={{ display: 'block' }}>{me.email}</span>}<RoleTag role={role} /></div></div>
          <Link role="menuitem" href="/app/settings/profile" onClick={close}><Icon name="people" />Your profile</Link>
          <Link role="menuitem" href="/app/tasks" onClick={close}><Icon name="check" />My tasks</Link>
          <Link role="menuitem" href="/app/settings/notifications" onClick={close}><Icon name="inbox" />Notifications</Link>
          {can('workspace.manage') && <Link role="menuitem" href="/app/settings/workspace" onClick={close}><Icon name="gear" />Organization settings</Link>}
          {can('billing.manage') && <Link role="menuitem" href="/app/settings/billing" onClick={close}><Icon name="file" />Plan and billing</Link>}
          <button role="menuitem" onClick={(e) => switchTheme(e.currentTarget)}><Icon name="moon" />Light or dark</button>
          <Link role="menuitem" href="/" onClick={close}><Icon name="home" />Taskmarg website</Link>
          <hr />
          <button role="menuitem" className="danger" onClick={logOut}><Icon name="out" />Log out</button>
        </div>
      )}
    </div>
  );
}
