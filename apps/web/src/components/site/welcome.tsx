'use client';
import { ROLES, ROLE_ABOUT, ROLE_LABEL } from '@trestle/shared';
import { useEffect, useState } from 'react';
import { useMe } from '@/hooks/queries';
import { api } from '@/lib/api';
import type { Project } from '@/lib/types';
import { TemplateOptions } from '@/components/app/dialogs';
import { rememberWorkspace } from '@/components/app/rail';
import { ProgressLine, Problem } from '@/components/ui/bits';
import { Field, FormError, isEmail, useForm } from '@/components/ui/form';
import { OrgFields, orgValues } from '@/components/settings/org-fields';
import { AuthFrame, enter } from './auth-frame';

/** Three steps after sign-up: set up the organization (the person becomes its founder), make a first project, add people with their roles. */
export function Welcome() {
  const me = useMe();
  const [step, setStep] = useState(1);
  const [workspace, setWorkspace] = useState('');
  const [project, setProject] = useState<Project | null>(null);
  const signedOut = me.error && 'status' in me.error && me.error.status === 401;
  // Someone who reloads halfway already has a workspace. The app itself takes over from there.
  const ready = !!me.data?.workspaces.length && !workspace;
  useEffect(() => { if (signedOut) enter('/login'); else if (ready) enter('/app/home'); }, [signedOut, ready]);

  if (me.error && !signedOut) return <div className="p-8"><Problem error={me.error} retry={me.refetch} /></div>;
  if (!me.data || ready) return <AuthFrame><div className="empty" role="status">Loading…</div></AuthFrame>;
  const finish = () => enter(project ? `/app/projects/${project.key}/board` : '/app/home');
  return (
    <AuthFrame>
      {step === 1 && <NameStep onDone={(id) => { rememberWorkspace(id); setWorkspace(id); setStep(2); }} />}
      {step === 2 && <ProjectStep ws={workspace} onDone={(p) => { setProject(p); setStep(3); }} />}
      {step === 3 && <InviteStep ws={workspace} onDone={finish} />}
    </AuthFrame>
  );
}
const Steps = ({ at }: { at: number }) => <><p className="sr">Step {at} of 3</p><div aria-hidden="true"><ProgressLine total={3} done={at} expected={at} color="#2733E6" /></div></>;

function NameStep({ onDone }: { onDone: (id: string) => void }) {
  const f = useForm({ check: (v) => (v.name ? undefined : { name: 'Give the organization a name.' }), send: async (v) => onDone((await api.post<{ id: string }>('/workspaces', orgValues(v))).id) });
  return (
    <form {...f.form} key="name">
      <Steps at={1} /><h1>Set up your organization</h1>
      <p className="muted">All projects, tasks and chat happen inside your organization. You will be its <b>{ROLE_LABEL.FOUNDER}</b> and can do everything in it. Admins and HR you add can also add people. Only the name is needed now, and you can change these details later in Settings.</p>
      <OrgFields error={f.fields.name} autoFocus />
      <FormError>{f.error}</FormError><div className="row"><button className="btn main" disabled={f.busy}>Continue</button></div>
    </form>
  );
}
function ProjectStep({ ws, onDone }: { ws: string; onDone: (p: Project | null) => void }) {
  const f = useForm({ check: (v) => (v.name ? undefined : { name: 'Give the project a name.' }), send: async (v) => onDone(await api.post<Project>(`/workspaces/${ws}/projects`, { name: v.name, template: v.template })) });
  return (
    <form {...f.form} key="project">
      <Steps at={2} /><h1>What are you working on first?</h1><p className="muted">A template adds a few starter tasks. You can delete them.</p>
      <TemplateOptions chosen="launch" />
      <Field label="Project name" error={f.fields.name}>{(p) => <input {...p} className="in" name="name" maxLength={80} />}</Field>
      <FormError>{f.error}</FormError><div className="row"><button className="btn main" disabled={f.busy}>Continue</button><button type="button" className="btn ghost" onClick={() => onDone(null)}>Skip for now</button></div>
    </form>
  );
}
function InviteStep({ ws, onDone }: { ws: string; onDone: () => void }) {
  const [sent, setSent] = useState<string[]>([]);
  const f = useForm({
    check: (v) => {
      const wrong = (v.emails ?? '').split(/[\s,;]+/).filter(Boolean).find((e) => !isEmail(e));
      return wrong ? { emails: `"${wrong}" is not a complete email address.` } : undefined;
    },
    send: async (v) => {
      const done = [...sent];
      for (const email of new Set((v.emails ?? '').split(/[\s,;]+/).filter(Boolean))) {
        if (done.includes(email)) continue; // a second try only sends the rest
        await api.post(`/workspaces/${ws}/invitations`, { email, role: v.role || 'EMPLOYEE' });
        done.push(email);
        setSent([...done]);
      }
      onDone();
    },
  });
  return (
    <form {...f.form} key="invite">
      <Steps at={3} /><h1>Add your team</h1><p className="muted">Each person gets an email to join your organization with the role you choose. You can change a role later. You can add more people any time in Settings, Members.</p>
      <Field label="Email addresses, separated by commas" error={f.fields.emails}>{(p) => <textarea {...p} className="in" name="emails" />}</Field>
      <div className="opts" role="radiogroup" aria-label="Their role">{[...ROLES].reverse().map((r) => <label className="opt" key={r}><input type="radio" name="role" value={r} defaultChecked={r === 'EMPLOYEE'} /><b>{ROLE_LABEL[r]}</b><span className="small muted">{ROLE_ABOUT[r]}</span></label>)}</div>
      <FormError>{f.error}</FormError><div className="row"><button className="btn main" disabled={f.busy}>Open workspace</button><button type="button" className="btn ghost" onClick={onDone}>Skip for now</button></div>
    </form>
  );
}
