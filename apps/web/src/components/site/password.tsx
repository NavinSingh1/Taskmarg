'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useConfig } from '@/hooks/queries';
import { authApi } from '@/lib/api';
import { Field, FormError, PasswordField, isEmail, useForm } from '@/components/ui/form';
import { AuthFrame, enter } from './auth-frame';

export function ForgotPassword() {
  const [sent, setSent] = useState('');
  const { data: config } = useConfig();
  const f = useForm({ check: (v) => (isEmail(v.email ?? '') ? undefined : { email: 'Enter a complete email address.' }), send: async (v) => { await authApi.askReset(v.email!); setSent(v.email!); } });
  return (
    <AuthFrame>
      <form {...f.form}>
        <h1>Reset your password</h1>
        {sent ? (
          <>
            <p role="status">If {sent} has an account, a link to choose a new password is on its way. It works for one hour.</p>
            {config?.mailIsMock && <p className="testmode">Email is in test mode. The link is written to the server log and to apps/api/.outbox.</p>}
          </>
        ) : (
          <>
            <p className="muted">Enter your email and we will send you a link to choose a new one.</p>
            <Field label="Work email" error={f.fields.email}>{(p) => <input {...p} className="in" type="email" name="email" autoComplete="email" />}</Field>
            <FormError>{f.error}</FormError>
            <button className="btn main" disabled={f.busy}>Send link</button>
          </>
        )}
        <p className="small muted"><Link className="link" href="/login">Back to log in</Link></p>
      </form>
    </AuthFrame>
  );
}

export function ResetPassword() {
  const params = useSearchParams();
  const token = params.get('token');
  const f = useForm({ check: (v) => ((v.password?.length ?? 0) >= 8 ? undefined : { password: 'Use at least 8 characters.' }), send: async (v) => { await authApi.reset(token!, v.password!); enter('/login?reset=1'); } });
  return (
    <AuthFrame>
      <form {...f.form}>
        <h1>Choose a new password</h1>
        {!token || params.has('error') ? <><p>This link has expired or was already used.</p><Link className="btn main" href="/forgot-password">Ask for a new link</Link></> : (
          <>
            <PasswordField isNew label="New password" hint="At least 8 characters. Every device is logged out." error={f.fields.password} />
            <FormError>{f.error}</FormError>
            <button className="btn main" disabled={f.busy}>Save password</button>
          </>
        )}
      </form>
    </AuthFrame>
  );
}
