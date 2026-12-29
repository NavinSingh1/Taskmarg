'use client';
import type { Role } from '@trestle/shared';
import { useCallback } from 'react';
import { useConfig, useSession } from '@/hooks/queries';
import { useDemoLogin } from '@/components/app/rail';
import { Confirm, useUi } from '@/components/ui/overlay';

/** Opens the demo in a role. Someone who is logged in to their own account is asked first, because the demo replaces that login. */
export function useOpenDemo() {
  const { data: session } = useSession();
  const { data: config } = useConfig();
  const login = useDemoLogin();
  const { modal } = useUi();
  const open = useCallback((role: Role) => {
    // A full load, because the router remembers that /app was closed before the login.
    const go = async () => { if (await login(role)) location.assign('/app/home'); };
    if (session && !session.user.email.endsWith('@demo.taskmarg.example')) modal(<Confirm title="Open the demo?" action="Open the demo" run={go}><p>You are logged in as {session.user.email}. Opening the demo logs you out of that account on this device.</p></Confirm>);
    else void go();
  }, [login, modal, session]);
  return { open, enabled: config?.demo ?? true, session };
}
