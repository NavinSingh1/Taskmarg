'use client';
import { useQuery } from '@tanstack/react-query';
import { ROLE_ABOUT, type Role, roleName } from '@trestle/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '@/hooks/queries';
import { ApiError, api, authApi } from '@/lib/api';
import { rememberWorkspace } from '@/components/app/rail';
import { Problem, messageOf } from '@/components/ui/bits';
import { Field, FormError, PasswordField, useForm } from '@/components/ui/form';
import { AuthFrame, enter } from './auth-frame';

interface Invitation { workspaceName: string; email: string; name: string; role: Role; hasAccount: boolean }

export function Invite({ token }: { token: string }) {
  const session = useSession();
  const invitation = useQuery({ queryKey: ['invitation', token], queryFn: () => api.get<Invitation>(`/invitations/${encodeURIComponent(token)}`) });
  const i = invitation.data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const join = async () => { const { workspaceId } = await api.post<{ workspaceId: string }>(`/invitations/${encodeURIComponent(token)}/accept`); rememberWorkspace(workspaceId); enter('/app/home'); };
  const f = useForm({
    check: (v) => ({ ...(i?.hasAccount || v.name ? {} : { name: 'Enter your name.' }), ...((v.password?.length ?? 0) >= (i?.hasAccount ? 1 : 8) ? {} : { password: i?.hasAccount ? 'Enter your password.' : 'Use at least 8 characters.' }) }),
    send: async (v) => { if (i!.hasAccount) await authApi.logIn(i!.email, v.password!); else await authApi.signUp(v.name!, i!.email, v.password!); await join(); },
  });

  if (invitation.error) return <AuthFrame>{invitation.error instanceof ApiError && invitation.error.status === 404 ? <div className="empty m-auto"><b>This invitation does not work any more</b><span>It was used, cancelled or is older than 7 days. Ask for a new one.</span><Link className="btn main" href="/login">Log in</Link></div> : <Problem error={invitation.error} retry={invitation.refetch} />}</AuthFrame>;
  if (!i || session.isPending) return <AuthFrame><div className="empty m-auto" role="status">Loading…</div></AuthFrame>;
  const signedIn = session.data?.user.email.toLowerCase() === i.email;
  const accept = async () => { setBusy(true); try { await join(); } catch (e) { setError(messageOf(e)); setBusy(false); } };
  return (
    <AuthFrame>
      <form {...f.form}>
        <h1>Join {i.workspaceName}</h1>
        <p className="muted">You are invited as {roleName(i.role)}. {ROLE_ABOUT[i.role]}</p>
        {signedIn ? <><p>You are logged in as {i.email}.</p><FormError>{error}</FormError><button type="button" className="btn main" onClick={accept} disabled={busy}>Join workspace</button></> : (
          <>
            {session.data && <p className="note">You are logged in as {session.data.user.email}. This invitation is for {i.email}, so continuing changes the login on this device.</p>}
            {!i.hasAccount && <Field label="Full name" error={f.fields.name}>{(p) => <input {...p} className="in" name="name" defaultValue={i.name} autoComplete="name" maxLength={80} />}</Field>}
            <Field label="Work email">{(p) => <input {...p} className="in" type="email" value={i.email} readOnly autoComplete="username" />}</Field>
            <PasswordField isNew={!i.hasAccount} hint={i.hasAccount ? undefined : 'At least 8 characters.'} error={f.fields.password} />
            <FormError>{f.error}</FormError>
            <button className="btn main" disabled={f.busy}>{i.hasAccount ? 'Log in and join' : 'Create account and join'}</button>
            {i.hasAccount && <p className="small muted"><Link className="link" href="/forgot-password">Forgot your password?</Link></p>}
          </>
        )}
      </form>
    </AuthFrame>
  );
}
