'use client';
import { useQueryClient } from '@tanstack/react-query';
import { PLAN_INFO, priceCents } from '@trestle/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { keys, useBilling } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { useTitle } from '@/hooks/title';
import { api } from '@/lib/api';
import { plural } from '@/lib/dates';
import { money } from '@/lib/tasks';
import { Gate } from '@/components/app/gate';
import { Locked, PageHead, Panel, Skeleton } from '@/components/ui/bits';
import { useUi } from '@/components/ui/overlay';

/** Stands in for the payment page of Razorpay or Stripe while BILLING_PROVIDER is "mock". */
function TestCheckout() {
  const { id } = useSpace();
  const params = useSearchParams();
  const router = useRouter();
  const client = useQueryClient();
  const { toast, fail } = useUi();
  const { data, error, refetch } = useBilling(id);
  const [busy, setBusy] = useState(false);
  const plan = params.get('plan') === 'BUSINESS' ? 'BUSINESS' : 'PRO';
  const yearly = params.get('yearly') === 'true';
  if (error || !data) return <Gate error={error} retry={refetch} what="Billing"><Skeleton /></Gate>;
  if (data.provider !== 'mock') return <Locked title="This page is only for test payments"><Link className="btn main" href="/app/settings/billing">Go to billing</Link></Locked>;
  const each = priceCents(plan, yearly);
  const months = yearly ? 12 : 1;
  const pay = async () => {
    setBusy(true);
    try { await api.post(`/workspaces/${id}/billing/mock-confirm`, { plan, yearly }); await client.invalidateQueries({ queryKey: keys.ws(id) }); router.replace('/app/settings/billing'); toast(`You are on the ${PLAN_INFO[plan].label} plan`); } catch (e) { fail(e); setBusy(false); }
  };
  return (
    <>
      <PageHead title="Checkout" />
      <div className="gap" style={{ maxWidth: 560 }}>
        <p className="testmode">Test mode. No card is asked for and no money moves.</p>
        <Panel title={`${PLAN_INFO[plan].label} plan`}>
          <div className="line"><div>{plural(data.seats, 'person')} at {money(each)} a month</div><span>{yearly ? '12 months' : '1 month'}</span></div>
          <div className="line"><div><b>Total today</b></div><b>{money(each * months * data.seats)}</b></div>
          <div className="line"><button className="btn main" onClick={pay} disabled={busy}>Complete test payment</button><Link className="btn" href="/app/settings/billing">Go back</Link></div>
        </Panel>
      </div>
    </>
  );
}
export default function CheckoutPage() {
  useTitle('Checkout');
  return <Gate needs="billing.manage" what="Billing"><TestCheckout /></Gate>;
}
