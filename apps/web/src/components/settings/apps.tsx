'use client';
import { useQueryClient } from '@tanstack/react-query';
import { planHas } from '@trestle/shared';
import { useState } from 'react';
import { useSlack } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import { UpgradeNote } from '@/components/app/upgrade';
import { Problem, Skeleton } from '@/components/ui/bits';
import { Field, FormError, useForm } from '@/components/ui/form';
import { useUi } from '@/components/ui/overlay';

export function Apps() {
  const { id, plan, isDemo } = useSpace();
  const client = useQueryClient();
  const { toast, fail } = useUi();
  const { data, error, refetch } = useSlack(id);
  const [busy, setBusy] = useState(false);
  const path = `/workspaces/${id}/integrations/slack`;
  const reload = () => client.invalidateQueries({ queryKey: ['ws', id, 'slack'] });
  const f = useForm({
    check: (v) => (v.url?.startsWith('https://hooks.slack.com/services/') ? undefined : { url: 'Paste an address that starts with https://hooks.slack.com/services/' }),
    send: async (v) => { await api.put(path, { url: v.url }); await reload(); toast('Slack connected'); },
  });
  const run = async (send: Promise<unknown>, done: string) => { setBusy(true); try { await send; await reload(); toast(done); } catch (e) { fail(e); } finally { setBusy(false); } };
  if (error) return <Problem error={error} retry={refetch} />;
  if (!data) return <Skeleton rows={3} />;
  if (!planHas(plan, 'slack')) return <UpgradeNote what="Slack" />;
  return (
    <section className="panel">
      <div className="line"><div><b style={{ fontWeight: 600 }}>Slack</b><br /><span className="small muted">Posts to a channel when tasks are created, finished or ready for review. Private projects are never posted.</span></div><span className={data.connected ? 'yes' : 'no'}>{data.connected ? 'Connected' : 'Not connected'}</span></div>
      {data.connected ? (
        <div className="line"><button className="btn" disabled={busy} onClick={() => run(api.post(`${path}/test`), 'Test message sent')}>Send a test message</button><button className="btn danger" disabled={busy} onClick={() => run(api.delete(path), 'Slack disconnected')}>Disconnect</button></div>
      ) : isDemo ? <p className="muted pad">This is the shared demo. Create your own workspace to connect Slack.</p> : (
        <form {...f.form} className="pad gap" style={{ maxWidth: 560 }}>
          <Field label="Incoming webhook address" hint="In Slack, open Apps, add Incoming Webhooks, choose a channel and copy the address here. It is stored on the server and never shown again." error={f.fields.url}>{(p) => <input {...p} className="in" name="url" type="url" autoComplete="off" maxLength={300} />}</Field>
          <FormError>{f.error}</FormError>
          <div><button className="btn main" disabled={f.busy}>Connect Slack</button></div>
        </form>
      )}
    </section>
  );
}
