'use client';
import { type Capability, ROLE_LABEL } from '@trestle/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useSpace } from '@/hooks/space';
import { ApiError } from '@/lib/api';
import { Locked, Problem } from '@/components/ui/bits';
import { UpgradeNote } from './upgrade';

/** Explains a page that the role or plan does not include, or that failed to load. The API refuses the data in any case. */
export function Gate({ needs, what, error, retry, children }: { needs?: Capability; what: string; error?: unknown; retry?: () => void; children: ReactNode }) {
  const { can, role } = useSpace();
  if ((needs && !can(needs)) || (error instanceof ApiError && error.code === 'forbidden')) return <Locked title="You do not have access to this page"><span>{what} is not open to the {ROLE_LABEL[role]} role. Ask an admin if you need it.</span><Link className="btn main" href="/app/home">Go to Home</Link></Locked>;
  if (error instanceof ApiError && error.code === 'plan_limit') return <UpgradeNote what={what} />;
  if (error) return <Problem error={error} retry={retry} />;
  return children;
}
