'use client';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useConfig } from '@/hooks/queries';
import { authApi, safeNext } from '@/lib/api';
import { Brand } from '@/components/ui/bits';
import { useUi } from '@/components/ui/overlay';
import { ProjectPaces, Sample } from './sections';

/** Form on the left, a picture of the product on the right. */
export const AuthFrame = ({ children }: { children: ReactNode }) => (
  <div className="auth">
    <div><Link href="/" aria-label="Taskmarg, website"><Brand /></Link>{children}</div>
    <aside><h2>Every project, task and deadline in one place.</h2><div className="panel pad" inert aria-hidden="true" style={{ minHeight: 300 }}><Sample><ProjectPaces keys={['WEB', 'MOB', 'ONB', 'CAM']} /></Sample></div></aside>
  </div>
);
/** Shown only when the server has Google keys. */
export function GoogleButton({ fallback }: { fallback: string }) {
  const { data } = useConfig();
  const { fail } = useUi();
  const next = safeNext(useSearchParams().get('next')) ?? fallback;
  if (!data?.googleLogin) return null;
  return <><button type="button" className="btn" onClick={() => authApi.google(next).catch(fail)}>Continue with Google</button><p className="muted small" style={{ textAlign: 'center' }}>or use your email</p></>;
}
/** After a login everything is loaded fresh, so nothing from an earlier account is left on the screen. */
export const enter = (to: string) => location.assign(to);
