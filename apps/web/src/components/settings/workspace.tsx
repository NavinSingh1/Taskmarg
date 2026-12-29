'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useWorkspace } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import { Field, FormError, useForm } from '@/components/ui/form';
import { OrgFields, orgValues } from './org-fields';
import { ModalHead, useUi } from '@/components/ui/overlay';

function DeleteWorkspace({ id, name }: { id: string; name: string }) {
  const f = useForm({
    check: (v) => (v.name === name ? undefined : { name: 'The name does not match.' }),
    send: async (v) => { await api.delete(`/workspaces/${id}`, { name: v.name }); location.assign('/app/home'); },
  });
  return (
    <>
      <ModalHead>Delete {name}?</ModalHead>
      <p>This deletes every project, task, file, message and invoice in the organization for everyone. It cannot be undone.</p>
      <form {...f.form} className="gap">
        <Field label={`Type ${name} to confirm`} error={f.fields.name}>{(p) => <input {...p} className="in" name="name" autoComplete="off" data-autofocus />}</Field>
        <FormError>{f.error}</FormError>
        <div><button className="btn danger" disabled={f.busy}>Delete this organization</button></div>
      </form>
    </>
  );
}

export function WorkspaceSettings() {
  const { id, name, isDemo } = useSpace();
  const detail = useWorkspace(id);
  const client = useQueryClient();
  const { toast, modal } = useUi();
  const f = useForm({
    check: (v) => (v.name ? undefined : { name: 'Give the organization a name.' }),
    send: async (v) => { await api.patch(`/workspaces/${id}`, orgValues(v)); await client.invalidateQueries(); toast('Changes saved'); },
  });
  const org = detail.data?.organization;
  return (
    <>
      <section className="panel">
        <header><h2>Organization</h2></header>
        {isDemo && <p className="muted" style={{ padding: '0 20px 4px' }}>This is the shared demo, so its details cannot be changed.</p>}
        {org ? (
          <form {...f.form} className="pad gap" style={{ maxWidth: 620 }} key={`${name}${JSON.stringify(org)}`}>
            <fieldset disabled={isDemo} className="gap" style={{ border: 0, padding: 0, margin: 0 }}><OrgFields name={name} details={org} error={f.fields.name} /></fieldset>
            <FormError>{f.error}</FormError>
            {!isDemo && <div><button className="btn main" disabled={f.busy}>Save changes</button></div>}
          </form>
        ) : <div className="pad"><span className="sk" style={{ height: 240, display: 'block' }} /></div>}
      </section>
      <section className="panel">
        <div className="line"><div><b>Export everything</b><br /><span className="small muted">Download every task in the organization as a CSV file.</span></div><a className="btn" href={`/api/v1/workspaces/${id}/export.csv`} download="tasks.csv">Download CSV</a></div>
        {!isDemo && <div className="line"><div><b>Delete organization</b><br /><span className="small muted">Removes everything for everyone. Export first if you want a copy.</span></div><button className="btn danger" onClick={() => modal(<DeleteWorkspace id={id} name={name} />)}>Delete</button></div>}
      </section>
    </>
  );
}
