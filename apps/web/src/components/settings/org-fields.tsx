'use client';
import type { Organization } from '@/lib/types';
import { Field } from '@/components/ui/form';

export const INDUSTRIES = ['Software and IT', 'Agency and consulting', 'Marketing and media', 'Finance and insurance', 'Healthcare', 'Education', 'Manufacturing', 'Retail and e-commerce', 'Construction and real estate', 'Logistics and transport', 'Non-profit', 'Government', 'Other'];
export const TEAM_SIZES = ['1–10', '11–50', '51–200', '201–1000', 'More than 1000'];

/** The organization's name and details, as form fields named after the API's fields. */
export function OrgFields({ name = '', details, error, autoFocus }: { name?: string; details?: Partial<Organization>; error?: string; autoFocus?: boolean }) {
  const d = details ?? {};
  return (
    <>
      <Field label="Organization name" hint="Usually your company or team name." error={error}>{(p) => <input {...p} className="in" name="name" defaultValue={name} maxLength={60} autoComplete="organization" data-autofocus={autoFocus || undefined} />}</Field>
      <div className="opts">
        <Field label="Industry">{(p) => <select {...p} className="in" name="industry" defaultValue={d.industry ?? ''}><option value="">Choose one</option>{INDUSTRIES.map((x) => <option key={x}>{x}</option>)}</select>}</Field>
        <Field label="Number of people">{(p) => <select {...p} className="in" name="teamSize" defaultValue={d.teamSize ?? ''}><option value="">Choose one</option>{TEAM_SIZES.map((x) => <option key={x}>{x}</option>)}</select>}</Field>
      </div>
      <div className="opts">
        <Field label="Country">{(p) => <input {...p} className="in" name="country" defaultValue={d.country} maxLength={80} autoComplete="country-name" />}</Field>
        <Field label="Phone">{(p) => <input {...p} className="in" name="phone" type="tel" defaultValue={d.phone} maxLength={40} autoComplete="tel" />}</Field>
      </div>
      <Field label="Website">{(p) => <input {...p} className="in" name="website" defaultValue={d.website} maxLength={200} placeholder="example.com" autoComplete="url" />}</Field>
      <Field label="Address">{(p) => <textarea {...p} className="in" name="address" defaultValue={d.address} maxLength={300} rows={2} autoComplete="street-address" />}</Field>
    </>
  );
}

/** Picks the organization fields out of submitted form values. */
export const orgValues = (v: Record<string, string>) => ({ name: v.name ?? '', industry: v.industry ?? '', teamSize: v.teamSize ?? '', country: v.country ?? '', website: v.website ?? '', phone: v.phone ?? '', address: v.address ?? '' });
