'use client';
import { useQueryClient } from '@tanstack/react-query';
import { RIGHTS, ROLES, ROLE_LABEL, type Role, countOwners, grantableRoles, mayChangeMember, mayLead, roleName, rolesFor } from '@trestle/shared';
import { keys, useInvitations } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import { long, plural } from '@/lib/dates';
import { InvitePerson, PersonProjects } from '@/components/app/dialogs';
import { Avatar, RoleTag } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { Confirm, useUi } from '@/components/ui/overlay';

export function Members() {
  const space = useSpace();
  const { id, people, me, role, isDemo, can } = space;
  const client = useQueryClient();
  const { modal, toast, fail } = useUi();
  const manage = can('members.manage');
  const invitations = useInvitations(id, manage);
  const owners = countOwners(people);
  const path = `/workspaces/${id}`;
  const run = async (send: Promise<unknown>, done: string) => { try { await send; toast(done); } catch (e) { fail(e); } finally { await client.invalidateQueries({ queryKey: keys.ws(id) }); } };
  const setRole = (userId: string, name: string, next: Role) => run(api.patch(`${path}/members/${userId}`, { role: next }), `${name} is now ${/^[AEH]/.test(next) ? 'an' : 'a'} ${roleName(next)}`);
  return (
    <>
      <section className="panel">
        <header><h2>{plural(people.length, 'person')}</h2>{manage && !isDemo && <button className="btn main push" onClick={() => modal(<InvitePerson space={space} />)}><Icon name="plus" />Add person</button>}</header>
        <p className="small muted rolecount" style={{ padding: '0 20px 10px' }}>{[...ROLES].reverse().map((r) => ({ r, n: people.filter((p) => p.role === r).length })).filter((x) => x.n).map((x) => `${x.n} ${roleName(x.r)}${x.n > 1 && x.r !== 'HR' ? 's' : ''}`).join(', ')}</p>
        {manage && isDemo && <p className="muted" style={{ padding: '0 20px 12px' }}>This is the shared demo. Create your own organization to add people.</p>}
        {!manage && <p className="note" style={{ margin: '0 20px 12px' }}><Icon name="lock" /><span>Only founders, admins and HR can add people to the organization or change roles, so they are read-only for you.</span></p>}
        {people.map((p) => (
          <div className="line who" key={p.id}>
            <Avatar person={p} /><div><b style={{ fontWeight: 600 }}>{p.name}</b>{p.id === me.id && <span className="muted"> (you)</span>}<br /><span className="small muted">{[p.jobTitle, p.email].filter(Boolean).join(', ')}</span></div>
            {space.managed.length > 0 && <button className="btn" aria-label={`Projects for ${p.name}`} onClick={() => modal(<PersonProjects space={space} person={p} />)}><Icon name="folder" />Projects</button>}
            {rolesFor(role, p.role, owners).length ? <select className="in auto" aria-label={`Role for ${p.name}`} value={p.role} onChange={(e) => setRole(p.id, p.name, e.target.value as Role)}>{rolesFor(role, p.role, owners).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select> : <RoleTag role={p.role} />}
            {p.id !== me.id && mayChangeMember(role, p.role, owners) && <button className="btn ghost icon" aria-label={`Remove ${p.name}`} onClick={() => modal(<Confirm title={`Remove ${p.name}?`} action="Remove person" run={async () => { await api.delete(`${path}/members/${p.id}`); await client.invalidateQueries({ queryKey: keys.ws(id) }); toast(`${p.name} removed`); }}><p>They lose access at once. Their tasks stay and become unassigned. Projects they lead move to {mayLead(role) ? 'you' : 'a founder or admin'}.</p></Confirm>)}><Icon name="trash" /></button>}
          </div>
        ))}
      </section>
      {!!invitations.data?.length && (
        <section className="panel">
          <header><h2>Open invitations</h2></header>
          {invitations.data.map((i) => <div className="line" key={i.id}><div><b style={{ fontWeight: 600 }}>{i.email}</b><br /><span className="small muted">Works until {long(i.expiresAt.slice(0, 10))}</span></div><RoleTag role={i.role} />{grantableRoles(role, owners).includes(i.role) && <button className="btn ghost icon" aria-label={`Cancel the invitation for ${i.email}`} onClick={() => run(api.delete(`${path}/invitations/${i.id}`), 'Invitation cancelled')}><Icon name="x" /></button>}</div>)}
        </section>
      )}
    </>
  );
}

export function RightsTable() {
  const cell = (v: string) => (!v ? <span className="no">No</span> : ['Yes', 'All', 'Everyone'].includes(v) ? <span className="yes"><Icon name="check" />{v}</span> : <span className="some">{v}</span>);
  return (
    <div className="scroll" tabIndex={0} aria-label="Permissions by role">
      <table className="rights">
        <thead><tr><th>What they can do</th>{[...ROLES].reverse().map((r) => <th key={r}>{ROLE_LABEL[r]}</th>)}</tr></thead>
        <tbody>{RIGHTS.map(([name, ...values]) => <tr key={name}><td>{name}</td>{values.reverse().map((v, i) => <td key={i}>{cell(v)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
export function Roles() {
  const { role } = useSpace();
  return <section className="panel"><header><h2>Roles and permissions</h2></header><p className="muted" style={{ padding: '0 20px 12px' }}>Your role is <RoleTag role={role} /></p><RightsTable /></section>;
}
