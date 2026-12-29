'use client';
import Link from 'next/link';
import { useSpace } from '@/hooks/space';
import { Locked } from '@/components/ui/bits';

/** Shown where a feature belongs to a paid plan. */
export function UpgradeNote({ what, plan = 'Pro' }: { what: string; plan?: 'Pro' | 'Business' }) {
  const { can } = useSpace();
  return (
    <Locked title={`${what} is part of the ${plan} plan`}>
      {can('billing.manage') ? <Link className="btn main" href="/app/settings/billing">See plans</Link> : <span>Ask an admin of this workspace to upgrade.</span>}
    </Locked>
  );
}
