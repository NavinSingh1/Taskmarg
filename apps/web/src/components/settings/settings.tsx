'use client';
import type { Capability } from '@trestle/shared';
import Link from 'next/link';
import type { ComponentType } from 'react';
import { useSpace } from '@/hooks/space';
import { useTitle } from '@/hooks/title';
import { authApi } from '@/lib/api';
import { Gate } from '@/components/app/gate';
import { Locked, PageHead } from '@/components/ui/bits';
import { useUi } from '@/components/ui/overlay';
import { Apps } from './apps';
import { AuditLog } from './audit';
import { BillingSettings } from './billing';
import { Members, Roles } from './members';
import { Notifications } from './notifications';
import { Profile } from './profile';
import { WorkspaceSettings } from './workspace';

const SECTIONS: Record<string, { label: string; needs?: Capability; body: ComponentType }> = {
  profile: { label: 'Profile', body: Profile },
  workspace: { label: 'Organization', needs: 'workspace.manage', body: WorkspaceSettings },
  members: { label: 'Members', body: Members },
  roles: { label: 'Roles', body: Roles },
  notifications: { label: 'Notifications', body: Notifications },
  billing: { label: 'Plan and billing', needs: 'billing.manage', body: BillingSettings },
  apps: { label: 'Connected apps', needs: 'integrations.manage', body: Apps },
  audit: { label: 'Audit log', needs: 'audit.read', body: AuditLog },
};

export function Settings({ section }: { section: string }) {
  const { can } = useSpace();
  const { fail } = useUi();
  const current = SECTIONS[section];
  useTitle(current?.label ?? 'Settings');
  const logOut = async () => { try { await authApi.logOut(); location.assign('/'); } catch (e) { fail(e); } }; // a full load, so nothing private stays in memory
  return (
    <>
      <PageHead title="Settings" actions={<button className="btn" onClick={logOut}>Log out</button>} />
      <div className="set">
        <nav aria-label="Settings">{Object.entries(SECTIONS).filter(([, s]) => !s.needs || can(s.needs)).map(([k, s]) => <Link key={k} href={`/app/settings/${k}`} scroll={false} aria-current={k === section ? 'page' : undefined}>{s.label}</Link>)}</nav>
        <div className="gap" style={{ alignContent: 'start' }}>{current ? <Gate needs={current.needs} what={current.label}><current.body /></Gate> : <Locked title="This page does not exist"><Link className="btn main" href="/app/settings/profile">Open your profile</Link></Locked>}</div>
      </div>
    </>
  );
}
