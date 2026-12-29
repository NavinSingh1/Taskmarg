'use client';
import { useQueryClient } from '@tanstack/react-query';
import { PLANS, PLAN_INFO, priceCents, type Plan } from '@trestle/shared';
import { useState } from 'react';
import { keys, useBilling } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import { long, plural } from '@/lib/dates';
import { fileSize, money } from '@/lib/tasks';
import { Empty, Problem, Skeleton } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { Confirm, useUi } from '@/components/ui/overlay';

export function BillingSettings() {
  const { id, isDemo } = useSpace();
  const client = useQueryClient();
  const { modal, toast, fail } = useUi();
  const { data, error, refetch } = useBilling(id);
  const [yearly, setYearly] = useState(false);
  const [busy, setBusy] = useState(false);
  if (error) return <Problem error={error} retry={refetch} />;
  if (!data) return <Skeleton rows={6} />;
  const info = PLAN_INFO[data.plan];
  const { subscription: sub } = data;

  const choose = async (plan: Plan) => {
    setBusy(true);
    try { const { url } = await api.post<{ url: string }>(`/workspaces/${id}/billing/checkout`, { plan, yearly }); location.assign(url); } catch (e) { fail(e); setBusy(false); }
  };
  const cancel = () => modal(
    <Confirm title={`Cancel the ${info.label} plan?`} action="Change to Free" run={async () => { await api.post(`/workspaces/${id}/billing/cancel`); await client.invalidateQueries({ queryKey: keys.ws(id) }); toast('Your plan was cancelled'); }}>
      <p>Nothing is deleted. On the Free plan you keep all your work, but cannot add projects or people beyond its limits, and reports, workload and the timeline are turned off.</p>
    </Confirm>,
  );
  return (
    <>
      {data.provider === 'mock' && <p className="testmode">Payments are in test mode. No card is asked for and no money moves.</p>}
      <section className="panel">
        <div className="line wrap" style={{ padding: '22px 18px' }}>
          <div>
            <h2 style={{ fontSize: 22 }}>{info.label} plan</h2>
            <p className="muted" style={{ marginTop: 5 }}>
              {sub && data.plan !== 'FREE' ? `${plural(sub.seats, 'person')} at ${money(priceCents(data.plan, sub.yearly))} each a month${sub.yearly ? ', billed yearly' : ''}.${sub.currentPeriodEnd ? ` ${sub.status === 'active' ? 'Next bill' : 'Ends'} ${long(sub.currentPeriodEnd.slice(0, 10))}.` : ''}`
                : isDemo ? 'The demo company has every feature turned on.' : `${plural(data.seats, 'person')} of ${info.members} used.`}
            </p>
            <p className="small muted" style={{ marginTop: 3 }}>{fileSize(data.storageBytes)} of {info.storageMb / 1024} GB of files used.</p>
          </div>
          {data.plan !== 'FREE' && !isDemo && <button className="btn" onClick={cancel}>Change to Free</button>}
        </div>
      </section>
      {!isDemo && (
        <section className="panel">
          <header><h2>Plans</h2><div className="seg push" role="group" aria-label="Billing period"><button aria-pressed={!yearly} onClick={() => setYearly(false)}>Monthly</button><button aria-pressed={yearly} onClick={() => setYearly(true)}>Yearly, save 20%</button></div></header>
          <div className="plans">
            {PLANS.map((p) => (
              <div key={p} className={p === data.plan ? 'on' : ''}>
                <div><b>{PLAN_INFO[p].label}</b><p style={{ fontSize: 24, fontWeight: 680 }}>{money(priceCents(p, yearly))}</p><p className="small muted">{p === 'FREE' ? 'for as long as you like' : 'per person each month'}</p><ul style={{ marginTop: 10 }}>{PLAN_INFO[p].features.map((f) => <li key={f}><Icon name="check" />{f}</li>)}</ul></div>
                {p === data.plan ? <span className="small muted">Your plan</span> : p !== 'FREE' && <button className="btn main" disabled={busy} onClick={() => choose(p)}>Choose {PLAN_INFO[p].label}</button>}
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="panel">
        <header><h2>Invoices</h2></header>
        {data.invoices.length ? <table><thead><tr><th>Date</th><th>Amount</th><th>Status</th></tr></thead><tbody>{data.invoices.map((i) => <tr key={i.id}><td>{long(i.issuedAt.slice(0, 10))}</td><td className="num">{money(i.amountCents, i.currency)}</td><td>{i.status}</td></tr>)}</tbody></table> : <Empty>There are no invoices yet.</Empty>}
      </section>
    </>
  );
}
