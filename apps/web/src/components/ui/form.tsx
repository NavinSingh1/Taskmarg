'use client';
import { type FormEvent, type ReactNode, useId, useRef, useState } from 'react';
import { ApiError } from '@/lib/api';
import { messageOf } from './bits';

export type Values = Record<string, string>;
type Fields = Record<string, string>;

/**
 * Runs a form: checks it, sends it, and keeps the errors.
 * `check` returns messages by field name. Errors from the API land on the same fields.
 */
export function useForm({ check, send }: { check?: (v: Values) => Fields | void; send: (v: Values, form: HTMLFormElement) => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Fields>({});
  const sending = useRef(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending.current) return;
    const form = e.currentTarget;
    const values = Object.fromEntries([...new FormData(form)].filter((x): x is [string, string] => typeof x[1] === 'string').map(([k, v]) => [k, /password/i.test(k) ? v : v.trim()]));
    const problems = check?.(values) ?? {};
    setFields(problems);
    setError('');
    const first = Object.keys(problems)[0];
    if (first) return void (form.elements.namedItem(first) as HTMLElement | null)?.focus?.();
    sending.current = true;
    setBusy(true);
    try {
      await send(values, form);
    } catch (x) {
      const known = x instanceof ApiError ? Object.fromEntries(Object.entries(x.fields).filter(([k]) => form.elements.namedItem(k))) : {};
      setFields(known);
      if (!Object.keys(known).length) setError(messageOf(x));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return { busy, error, fields, setError, form: { onSubmit, noValidate: true } };
}

/** Label, control and error as one unit. The control is given its id and error state. */
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (props: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId();
  const about = [error && `${id}e`, hint && `${id}h`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': about })}
      {error && <span id={`${id}e`} className="err" role="alert">{error}</span>}
      {hint && <span id={`${id}h`} className="small muted" style={{ fontWeight: 400 }}>{hint}</span>}
    </div>
  );
}
export const FormError = ({ children }: { children: string }) => (children ? <p className="late small" role="alert">{children}</p> : null);

export function PasswordField({ name = 'password', label = 'Password', error, isNew, hint }: { name?: string; label?: string; error?: string; isNew?: boolean; hint?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <Field label={label} error={error} hint={hint}>
      {(p) => (
        <div className="pwbox">
          <input {...p} className="in" name={name} type={shown ? 'text' : 'password'} autoComplete={isNew ? 'new-password' : 'current-password'} maxLength={128} />
          <button type="button" onClick={() => setShown(!shown)} aria-pressed={shown} aria-label="Show password">{shown ? 'Hide' : 'Show'}</button>
        </div>
      )}
    </Field>
  );
}
export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
