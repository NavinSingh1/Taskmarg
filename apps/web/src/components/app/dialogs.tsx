'use client';
import { useQueryClient } from '@tanstack/react-query';
import { IMPORT_FIELDS, type ImportField, LABELS, PRIORITY_LABEL, PROJECT_COLORS, ROLE_ABOUT, ROLE_LABEL, STATUS_LABEL, TEMPLATES, type TaskStatus, countOwners, grantableRoles, guessColumns, parseCsv, seesAllProjects, toIsoDay } from '@trestle/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { keys } from '@/hooks/queries';
import { projectHref, useSpace } from '@/hooks/space';
import { ApiError, api } from '@/lib/api';
import { addDays, nextWorkday, plural, today } from '@/lib/dates';
import type { Project, Task } from '@/lib/types';
import { vars } from '@/components/ui/bits';
import { Field, FormError, isEmail, useForm } from '@/components/ui/form';
import { Icon } from '@/components/ui/icon';
import { OrgFields, orgValues } from '@/components/settings/org-fields';
import { ModalHead, useUi } from '@/components/ui/overlay';

type Preset = { projectId?: string; status?: TaskStatus; title?: string; description?: string; /** Runs after the task is made. */ after?: (task: Task) => Promise<unknown> };

/** Each dialog is rendered outside the workspace tree, so it is given the space it belongs to. */
type Space = ReturnType<typeof useSpace>;

function NewTask({ space, preset }: { space: Space; preset: Preset }) {
  const { close, toast } = useUi();
  const client = useQueryClient();
  const [projectId, setProjectId] = useState(space.managed.some((p) => p.id === preset.projectId) ? preset.projectId! : (space.managed[0]?.id ?? ''));
  const f = useForm({
    check: (v) => ({ ...(v.title ? {} : { title: 'Give the task a title.' }), ...(v.start && v.due && v.start > v.due ? { due: 'The due date is before the start date.' } : {}) }),
    send: async (v) => {
      const task = await api.post<Task>(`/workspaces/${space.id}/tasks`, { projectId: v.projectId, title: v.title, assigneeId: v.assigneeId || null, priority: Number(v.priority), label: v.label, description: v.description, status: preset.status ?? 'TODO', ...(v.start ? { start: v.start } : {}), ...(v.due ? { due: v.due } : {}) });
      await preset.after?.(task).catch(() => {}); // the task is there either way
      await client.invalidateQueries({ queryKey: keys.ws(space.id) });
      close();
      toast(`${task.code} created`);
    },
  });
  const due = nextWorkday(addDays(today(), 5));
  return (
    <>
      <ModalHead>New task</ModalHead>
      <form {...f.form} className="gap" style={{ gap: 16 }}>
        <Field label="Title" error={f.fields.title}>{(p) => <input {...p} className="in" name="title" maxLength={200} defaultValue={preset.title} data-autofocus />}</Field>
        <div className="opts">
          <Field label="Project">{(p) => <select {...p} className="in" name="projectId" value={projectId} onChange={(e) => setProjectId(e.target.value)}>{space.managed.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>
          <Field label="Assignee">{(p) => <select {...p} className="in" name="assigneeId" defaultValue={space.me.id}><option value="">Nobody</option>{space.people.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>
          <Field label="Start" error={f.fields.start}>{(p) => <input {...p} className="in" type="date" name="start" defaultValue={today()} />}</Field>
          <Field label="Due" error={f.fields.due}>{(p) => <input {...p} className="in" type="date" name="due" defaultValue={due} />}</Field>
          <Field label="Priority">{(p) => <select {...p} className="in" name="priority" defaultValue="2">{PRIORITY_LABEL.map((x, i) => <option key={x} value={i}>{x}</option>)}</select>}</Field>
          <Field label="Label">{(p) => <select {...p} className="in" name="label">{LABELS.map((x) => <option key={x}>{x}</option>)}</select>}</Field>
        </div>
        <Field label="Description">{(p) => <textarea {...p} className="in" name="description" maxLength={10000} defaultValue={preset.description} />}</Field>
        <FormError>{f.error}</FormError>
        <div><button className="btn main" disabled={f.busy}>Create task</button></div>
      </form>
    </>
  );
}
export function useNewTask() {
  const space = useSpace();
  const { modal } = useUi();
  return (preset: Preset = {}) => modal(<NewTask space={space} preset={preset} />);
}

export const TemplateOptions = ({ chosen = 'blank' }: { chosen?: string }) => (
  <div className="opts" role="radiogroup" aria-label="Template">
    {Object.entries(TEMPLATES).map(([k, t]) => <label className="opt" key={k}><input type="radio" name="template" value={k} defaultChecked={k === chosen} /><b>{t.name}</b><span className="small muted">{t.about}</span></label>)}
  </div>
);

const PrivacyField = ({ value }: { value?: boolean }) => (
  <Field label="Privacy" hint="Only people on the project, managers, admins and founders can open it.">{(p) => <select {...p} className="in" name="isPrivate" defaultValue={value ? '1' : ''}><option value="">Normal</option><option value="1">Private, never posted to Slack</option></select>}</Field>
);

function NewProject({ space }: { space: Space }) {
  const { close, toast } = useUi();
  const client = useQueryClient();
  const router = useRouter();
  const [full, setFull] = useState(false);
  const f = useForm({
    check: (v) => (v.name ? undefined : { name: 'Give the project a name.' }),
    send: async (v) => {
      try {
        const project = await api.post<Project>(`/workspaces/${space.id}/projects`, { name: v.name, about: v.about, template: v.template, isPrivate: v.isPrivate === '1' });
        await client.invalidateQueries({ queryKey: keys.ws(space.id) });
        close();
        router.push(projectHref(project));
        toast(`${project.name} created`);
      } catch (e) {
        setFull(e instanceof ApiError && e.code === 'plan_limit');
        throw e;
      }
    },
  });
  return (
    <>
      <ModalHead>New project</ModalHead>
      <form {...f.form} className="gap" style={{ gap: 16 }}>
        <Field label="Project name" error={f.fields.name}>{(p) => <input {...p} className="in" name="name" maxLength={80} data-autofocus />}</Field>
        <TemplateOptions />
        <Field label="What is it for?" hint="One or two sentences, shown on the project overview.">{(p) => <textarea {...p} className="in" name="about" maxLength={600} style={{ minHeight: 62 }} />}</Field>
        <PrivacyField />
        <FormError>{f.error}</FormError>
        <div className="row"><button className="btn main" disabled={f.busy}>Create project</button>{full && space.can('billing.manage') && <button type="button" className="btn" onClick={() => { close(); router.push('/app/settings/billing'); }}>See plans</button>}</div>
      </form>
    </>
  );
}
export function useNewProject() {
  const space = useSpace();
  const { modal } = useUi();
  return () => modal(<NewProject space={space} />);
}

export function EditProject({ space, project }: { space: Space; project: Project }) {
  const { close, toast } = useUi();
  const client = useQueryClient();
  const f = useForm({
    check: (v) => (v.name ? undefined : { name: 'Give the project a name.' }),
    send: async (v) => {
      await api.patch(`/workspaces/${space.id}/projects/${project.id}`, { name: v.name, about: v.about, color: v.color, isPrivate: v.isPrivate === '1' });
      await client.invalidateQueries({ queryKey: keys.ws(space.id) });
      close();
      toast('Changes saved');
    },
  });
  return (
    <>
      <ModalHead>Edit project</ModalHead>
      <form {...f.form} className="gap" style={{ gap: 16 }}>
        <Field label="Project name" error={f.fields.name}>{(p) => <input {...p} className="in" name="name" maxLength={80} defaultValue={project.name} data-autofocus />}</Field>
        <Field label="What is it for?">{(p) => <textarea {...p} className="in" name="about" maxLength={600} defaultValue={project.about} />}</Field>
        <div className="field"><span>Colour</span><div className="swatches" role="radiogroup" aria-label="Colour">{PROJECT_COLORS.map((c, i) => <label key={c.color} style={vars({ '--c': c.color })}><input type="radio" name="color" value={c.color} aria-label={`Colour ${i + 1}`} defaultChecked={c.color === project.color} /></label>)}</div></div>
        <PrivacyField value={project.isPrivate} />
        <FormError>{f.error}</FormError>
        <div><button className="btn main" disabled={f.busy}>Save changes</button></div>
      </form>
    </>
  );
}

const FIELD_LABEL: Record<ImportField, string> = { title: 'Title', description: 'Description', status: 'Status', priority: 'Priority', label: 'Label', assignee: 'Assignee email', start: 'Start date', due: 'Due date' };

export function ImportTasks({ space, project }: { space: Space; project: Project }) {
  const { close, toast } = useUi();
  const client = useQueryClient();
  const [rows, setRows] = useState<string[][]>([]);
  const [columns, setColumns] = useState<Record<ImportField, number>>(guessColumns([]));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [header, ...body] = rows;

  const read = async (file?: File) => {
    setError('');
    if (!file) return;
    if (file.size > 2_000_000) return setError('This file is larger than 2 MB. Split it into smaller files.');
    const parsed = parseCsv(await file.text());
    if (parsed.length < 2) return setError('This file has no rows under the headings.');
    if (parsed.length > 501) return setError(`This file has ${parsed.length - 1} rows. Import up to 500 at a time.`);
    setRows(parsed);
    setColumns(guessColumns(parsed[0]!));
  };
  const send = async () => {
    if (columns.title < 0) return setError('Choose the column that holds the title.');
    setBusy(true);
    setError('');
    try {
      const list = body.map((r) => Object.fromEntries(IMPORT_FIELDS.flatMap((k) => { const v = columns[k] < 0 ? '' : (r[columns[k]] ?? ''); return v ? [[k, k === 'start' || k === 'due' ? toIsoDay(v) : v]] : []; })));
      const { imported } = await api.post<{ imported: number }>(`/workspaces/${space.id}/projects/${project.id}/import`, { rows: list });
      await client.invalidateQueries({ queryKey: keys.ws(space.id) });
      close();
      toast(`${plural(imported, 'task')} imported`);
    } catch (e) {
      const field = e instanceof ApiError ? Object.keys(e.fields)[0]?.match(/^rows\.(\d+)\.(\w+)/) : null;
      setError(field ? `Row ${Number(field[1]) + 1}: ${(e as ApiError).fields[field[0]]}. Nothing was imported.` : e instanceof ApiError ? `${e.message} Nothing was imported.` : 'The import did not work. Try again.');
      setBusy(false);
    }
  };
  return (
    <>
      <ModalHead>Import tasks</ModalHead>
      <label className="drop"><Icon name="file" /><span>{rows.length ? 'Choose a different file' : 'Choose a CSV file with one task per row'}</span><input type="file" accept=".csv,text/csv" className="sr" onChange={(e) => void read(e.target.files?.[0])} /></label>
      {!rows.length && <p className="small muted">The first row holds the headings. Status is To do, In progress, In review or {STATUS_LABEL.DONE}. Dates look like 2027-03-31 or 31/03/2027.</p>}
      {header && (
        <>
          <div className="opts">{IMPORT_FIELDS.map((k) => <Field key={k} label={FIELD_LABEL[k]}>{(p) => <select {...p} className="in" value={columns[k]} onChange={(e) => setColumns({ ...columns, [k]: Number(e.target.value) })}><option value={-1}>Not in the file</option>{header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}</select>}</Field>)}</div>
          <div className="scroll"><table className="table-tight"><caption className="sr">First rows of the file</caption><thead><tr>{IMPORT_FIELDS.filter((k) => columns[k] >= 0).map((k) => <th key={k}>{FIELD_LABEL[k]}</th>)}</tr></thead><tbody>{body.slice(0, 4).map((r, i) => <tr key={i}>{IMPORT_FIELDS.filter((k) => columns[k] >= 0).map((k) => <td key={k} className="trunc" style={{ maxWidth: 180 }}>{r[columns[k]]}</td>)}</tr>)}</tbody></table></div>
        </>
      )}
      <FormError>{error}</FormError>
      {header && <div><button className="btn main" onClick={send} disabled={busy}>Import {plural(body.length, 'task')}</button></div>}
    </>
  );
}

export function InvitePerson({ space }: { space: Space }) {
  const { close, toast } = useUi();
  const client = useQueryClient();
  const [sent, setSent] = useState<{ email: string; url: string } | null>(null);
  const roles = grantableRoles(space.role, countOwners(space.people));
  const f = useForm({
    check: (v) => (isEmail(v.email ?? '') ? undefined : { email: 'Enter a complete email address.' }),
    send: async (v) => {
      const { url } = await api.post<{ url: string }>(`/workspaces/${space.id}/invitations`, { email: v.email, name: v.name, jobTitle: v.jobTitle, role: v.role });
      await client.invalidateQueries({ queryKey: ['ws', space.id, 'invitations'] });
      setSent({ email: v.email!, url });
    },
  });
  if (sent) return (
    <>
      <ModalHead>Invitation sent</ModalHead>
      <p>{sent.email} has an email with a link to join. You can also send them the link yourself. It works once, for 7 days.</p>
      <div className="linkbox"><input className="in" readOnly value={sent.url} aria-label="Invitation link" onFocus={(e) => e.target.select()} /><button className="btn" onClick={() => navigator.clipboard.writeText(sent.url).then(() => toast('Link copied'), () => toast('Copying was blocked. Select the link and copy it.'))}>Copy link</button></div>
      <div className="row"><button className="btn main" onClick={close}>Done</button><button className="btn" onClick={() => setSent(null)}>Add another person</button></div>
    </>
  );
  return (
    <>
      <ModalHead>Add a person</ModalHead>
      <form {...f.form} className="gap" style={{ gap: 16 }}>
        <Field label="Work email" error={f.fields.email}>{(p) => <input {...p} className="in" type="email" name="email" maxLength={200} data-autofocus />}</Field>
        <div className="opts">
          <Field label="Full name">{(p) => <input {...p} className="in" name="name" maxLength={80} />}</Field>
          <Field label="Job title">{(p) => <input {...p} className="in" name="jobTitle" maxLength={80} />}</Field>
        </div>
        <div className="opts" role="radiogroup" aria-label="Role">{roles.map((r) => <label className="opt" key={r}><input type="radio" name="role" value={r} defaultChecked={r === 'EMPLOYEE'} /><b>{ROLE_LABEL[r]}</b><span className="small muted">{ROLE_ABOUT[r]}</span></label>)}</div>
        <FormError>{f.error}</FormError>
        <div><button className="btn main" disabled={f.busy}>Send invitation</button></div>
      </form>
    </>
  );
}

/** Puts one person on several projects, or takes them off. Lists only the projects the viewer manages. */
export function PersonProjects({ space, person }: { space: Space; person: Space['people'][number] }) {
  const { close, toast } = useUi();
  const client = useQueryClient();
  const was = space.managed.filter((p) => p.team.includes(person.id)).map((p) => p.id);
  const [on, setOn] = useState(was);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const add = on.filter((id) => !was.includes(id));
  const remove = was.filter((id) => !on.includes(id));
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api.patch(`/workspaces/${space.id}/projects/members/${person.id}`, { add, remove });
      await client.invalidateQueries({ queryKey: keys.ws(space.id) });
      close();
      toast(`Projects for ${person.name} saved`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'The changes were not saved. Try again.');
      setBusy(false);
    }
  };
  return (
    <>
      <ModalHead>Projects for {person.name}</ModalHead>
      <p className="muted">{space.role === 'TEAM_LEAD' ? 'Choose from the projects you lead.' : 'Choose every project this person works on.'}{seesAllProjects(person.role) && ' Managers, admins and founders can open every project, even ones they are not on.'}</p>
      <div role="group" aria-label="Projects">
        {space.managed.map((p) => {
          const tasks = space.tasksOf(p.id).filter((t) => t.assigneeId === person.id).length;
          const fixed = p.leadId === person.id ? 'Leads this project' : tasks > 0 && was.includes(p.id) ? `Has ${plural(tasks, 'task')} here. Reassign first to remove.` : '';
          return (
            <label className="line" key={p.id} style={{ paddingInline: 0, cursor: fixed ? 'default' : 'pointer' }}>
              <input type="checkbox" checked={on.includes(p.id)} disabled={!!fixed || busy} onChange={(e) => setOn(e.target.checked ? [...on, p.id] : on.filter((id) => id !== p.id))} style={{ width: 20, height: 20, flex: 'none', accentColor: 'var(--accent)' }} />
              <div><b style={{ fontWeight: 600 }}>{p.name}</b>{fixed && <><br /><span className="small muted">{fixed}</span></>}</div>
            </label>
          );
        })}
      </div>
      <FormError>{error}</FormError>
      <div className="row"><button className="btn main" onClick={save} disabled={busy || (!add.length && !remove.length)}>Save changes</button><button className="btn" onClick={close}>Cancel</button></div>
    </>
  );
}

function NewWorkspace({ onDone }: { onDone: (id: string) => void }) {
  const { close } = useUi();
  const f = useForm({ check: (v) => (v.name ? undefined : { name: 'Give the organization a name.' }), send: async (v) => { const { id } = await api.post<{ id: string }>('/workspaces', orgValues(v)); close(); onDone(id); } });
  return (
    <>
      <ModalHead>New organization</ModalHead>
      <p className="muted">People, projects and billing are separate in each organization. You will be its founder.</p>
      <form {...f.form} className="gap">
        <OrgFields error={f.fields.name} autoFocus />
        <FormError>{f.error}</FormError>
        <div><button className="btn main" disabled={f.busy}>Create organization</button></div>
      </form>
    </>
  );
}
export function useNewWorkspace(onDone: (id: string) => void) {
  const { modal } = useUi();
  return () => modal(<NewWorkspace onDone={onDone} />);
}
