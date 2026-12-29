import type { Metadata } from 'next';
import { type ReactNode, Suspense } from 'react';
import { WorkspaceShell } from '@/components/app/workspace-shell';

export const metadata: Metadata = { robots: { index: false } };
export default function AppLayout({ children }: { children: ReactNode }) {
  return <Suspense><WorkspaceShell>{children}</WorkspaceShell></Suspense>;
}
