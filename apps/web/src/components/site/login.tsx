'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { authApi, safeNext } from '@/lib/api';
import { Field, FormError, PasswordField, isEmail, useForm } from '@/components/ui/form';
import { AuthFrame, GoogleButton, enter } from './auth-frame';
import { useOpenDemo } from './demo';

export function Login() {
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const { open, enabled } = useOpenDemo();
  const f = useForm({
    check: (v) => ({ ...(isEmail(v.email ?? '') ? {} : { email: 'Enter a complete email address.' }), ...(v.password ? {} : { password: 'Enter your password.' }) }),
    send: async (v) => { await authApi.logIn(v.email!, v.password!); enter(next ?? '/app/home'); },
  });
  return (
    <AuthFrame>
      <form {...f.form}>
        <h1>Welcome back</h1>
        {params.has('reset') && <p className="note" role="status">Your password was changed. Log in with the new one.</p>}
        <GoogleButton fallback="/app/home" />
        <Field label="Work email" error={f.fields.email}>{(p) => <input {...p} className="in" type="email" name="email" autoComplete="email" defaultValue={params.get('email') ?? ''} />}</Field>
        <PasswordField error={f.fields.password} />
        <FormError>{f.error}</FormError>
        <button className="btn main" disabled={f.busy}>Log in</button>
        <p className="small muted"><Link className="link" href="/forgot-password">Forgot your password?</Link></p>
        <p className="small muted">New here? <Link className="link" href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</Link></p>
        {enabled && <p className="small muted">Just looking? <button type="button" className="link" onClick={() => open('ADMIN')}>Open the demo</button></p>}
      </form>
    </AuthFrame>
  );
}
