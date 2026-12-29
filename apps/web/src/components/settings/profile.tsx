'use client';
import { useQueryClient } from '@tanstack/react-query';
import { ROLE_ABOUT } from '@trestle/shared';
import { useSpace } from '@/hooks/space';
import { api, authApi } from '@/lib/api';
import { Avatar, RoleTag } from '@/components/ui/bits';
import { Field, FormError, PasswordField, useForm } from '@/components/ui/form';
import { Icon } from '@/components/ui/icon';
import { useUi } from '@/components/ui/overlay';

export function Profile() {
  const { id, me, role, isDemo } = useSpace();
  const client = useQueryClient();
  const { toast } = useUi();
  const profile = useForm({
    check: (v) => (v.name ? undefined : { name: 'Enter your name.' }),
    send: async (v) => {
      if (v.name !== me.name) await authApi.rename(v.name!);
      if (v.jobTitle !== me.jobTitle) await api.patch(`/workspaces/${id}/members/${me.id}`, { jobTitle: v.jobTitle });
      await client.invalidateQueries();
      toast('Changes saved');
    },
  });
  const password = useForm({
    check: (v) => ({ ...(v.password ? {} : { password: 'Enter your current password.' }), ...(v.newPassword && v.newPassword.length >= 8 ? {} : { newPassword: 'Use at least 8 characters.' }) }),
    send: async (v, form) => { await authApi.changePassword(v.password!, v.newPassword!); form.reset(); toast('Password changed. Other devices were logged out.'); },
  });
  return (
    <>
      {isDemo && <p className="note"><Icon name="lock" /><span>You are using a shared demo account, so its name and password cannot be changed.</span></p>}
      <section className="panel">
        <header><h2>Your profile</h2></header>
        <form {...profile.form} className="pad gap" style={{ maxWidth: 520 }} key={`${me.name}${me.jobTitle}`}>
          <div className="row"><Avatar person={me} size="l" /><div><RoleTag role={role} /><p className="small muted" style={{ marginTop: 5 }}>{ROLE_ABOUT[role]}</p></div></div>
          <Field label="Full name" error={profile.fields.name}>{(p) => <input {...p} className="in" name="name" defaultValue={me.name} maxLength={80} autoComplete="name" disabled={isDemo} />}</Field>
          <Field label="Job title">{(p) => <input {...p} className="in" name="jobTitle" defaultValue={me.jobTitle} maxLength={80} autoComplete="organization-title" disabled={isDemo} />}</Field>
          <Field label="Email">{(p) => <input {...p} className="in" value={me.email} readOnly disabled />}</Field>
          <FormError>{profile.error}</FormError>
          {!isDemo && <div><button className="btn main" disabled={profile.busy}>Save changes</button></div>}
        </form>
      </section>
      {!isDemo && (
        <section className="panel">
          <header><h2>Change password</h2></header>
          <form {...password.form} className="pad gap" style={{ maxWidth: 520 }}>
            <PasswordField label="Current password" error={password.fields.password} />
            <PasswordField name="newPassword" label="New password" isNew hint="At least 8 characters." error={password.fields.newPassword} />
            <FormError>{password.error}</FormError>
            <div><button className="btn" disabled={password.busy}>Change password</button></div>
          </form>
        </section>
      )}
    </>
  );
}
