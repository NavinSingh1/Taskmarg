'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { authApi, safeNext } from '@/lib/api';
import { Field, FormError, PasswordField, type Values, isEmail, useForm } from '@/components/ui/form';
import { AuthFrame, GoogleButton, enter } from './auth-frame';

export const checkSignUp = (v: Values) => ({ ...(v.name ? {} : { name: 'Enter your name.' }), ...(isEmail(v.email ?? '') ? {} : { email: 'Enter a complete email address.' }), ...((v.password?.length ?? 0) >= 8 ? {} : { password: 'Use at least 8 characters.' }) });

export function SignUp() {
  const next = safeNext(useSearchParams().get('next'));
  const f = useForm({ check: checkSignUp, send: async (v) => { await authApi.signUp(v.name!, v.email!, v.password!); enter('/welcome'); } });
  return (
    <AuthFrame>
      <form {...f.form}>
        <h1>Create your account</h1>
        <GoogleButton fallback="/app/home" />
        <Field label="Full name" error={f.fields.name}>{(p) => <input {...p} className="in" name="name" autoComplete="name" maxLength={80} />}</Field>
        <Field label="Work email" error={f.fields.email}>{(p) => <input {...p} className="in" type="email" name="email" autoComplete="email" maxLength={200} />}</Field>
        <PasswordField isNew hint="At least 8 characters." error={f.fields.password} />
        <FormError>{f.error}</FormError>
        <button className="btn main" disabled={f.busy}>Create account</button>
        <p className="small muted">Already have an account? <Link className="link" href={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Log in</Link></p>
        <p className="small muted">By creating an account you agree to the <Link className="link" href="/terms">terms</Link> and <Link className="link" href="/privacy">privacy notice</Link>.</p>
      </form>
    </AuthFrame>
  );
}
