'use client';
import { useQueryClient } from '@tanstack/react-query';
import { LABELS } from '@trestle/shared';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useFilters } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import { type Filter, hasFilter } from '@/lib/tasks';
import type { SavedFilter } from '@/lib/types';
import { Field, FormError, useForm } from '@/components/ui/form';
import { Icon } from '@/components/ui/icon';
import { ModalHead, useUi } from '@/components/ui/overlay';

/** Filters live in the address, so they survive a reload, follow you between views and can be shared. */
export function useFilter() {
  const params = useSearchParams();
  const filter = useMemo<Filter>(() => ({ q: params.get('q') ?? undefined, assigneeId: params.get('who') ?? undefined, priority: Number(params.get('priority')) || undefined, label: params.get('label') ?? undefined }), [params]);
  const set = (f: Filter) => {
    const next = new URLSearchParams(location.search);
    for (const [k, v] of Object.entries({ q: f.q, who: f.assigneeId, priority: f.priority, label: f.label })) if (v) next.set(k, String(v)); else next.delete(k);
    history.replaceState(null, '', `${location.pathname}${next.size ? `?${next}` : ''}`);
  };
  return { filter, set, clear: () => set({}) };
}

function SaveFilter({ id, filter }: { id: string; filter: Filter }) {
  const { close, toast } = useUi();
  const client = useQueryClient();
  const f = useForm({
    check: (v) => (v.name ? undefined : { name: 'Give the filter a name.' }),
    send: async (v) => { await api.post(`/workspaces/${id}/filters`, { name: v.name, ...Object.fromEntries(Object.entries(filter).filter(([, x]) => x)) }); await client.invalidateQueries({ queryKey: ['ws', id, 'filters'] }); close(); toast('Filter saved'); },
  });
  return (
    <>
      <ModalHead>Save this filter</ModalHead>
      <form {...f.form} className="gap">
        <Field label="Name" hint="Only you see your saved filters." error={f.fields.name}>{(p) => <input {...p} className="in" name="name" maxLength={40} data-autofocus placeholder="High priority design" />}</Field>
        <FormError>{f.error}</FormError>
        <div><button className="btn main" disabled={f.busy}>Save filter</button></div>
      </form>
    </>
  );
}

export function FilterBar() {
  const { id, people } = useSpace();
  const { filter, set, clear } = useFilter();
  const { modal, fail } = useUi();
  const client = useQueryClient();
  const saved = useFilters(id);
  const [text, setText] = useState(filter.q ?? '');
  const [seen, setSeen] = useState(filter.q);
  if (seen !== filter.q) { setSeen(filter.q); if ((filter.q ?? '') !== text.trim()) setText(filter.q ?? ''); }

  const remove = async (f: SavedFilter) => {
    try { await api.delete(`/workspaces/${id}/filters/${f.id}`); await client.invalidateQueries({ queryKey: ['ws', id, 'filters'] }); } catch (e) { fail(e); }
  };
  return (
    <>
      <div className="filters">
        <input className="in" type="search" placeholder="Filter tasks" aria-label="Filter tasks by name" value={text} maxLength={100} onChange={(e) => { setText(e.target.value); set({ ...filter, q: e.target.value.trim() }); }} />
        <select className="in auto" aria-label="Assignee" value={filter.assigneeId ?? ''} onChange={(e) => set({ ...filter, assigneeId: e.target.value })}><option value="">Anyone</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select className="in auto" aria-label="Priority" value={filter.priority ?? ''} onChange={(e) => set({ ...filter, priority: Number(e.target.value) })}><option value="">Any priority</option><option value="3">High</option><option value="2">Medium</option><option value="1">Low</option></select>
        <select className="in auto" aria-label="Label" value={filter.label ?? ''} onChange={(e) => set({ ...filter, label: e.target.value })}><option value="">Any label</option>{LABELS.map((l) => <option key={l}>{l}</option>)}</select>
        {hasFilter(filter) && <><button className="btn ghost" onClick={clear}>Clear filters</button><button className="btn ghost" onClick={() => modal(<SaveFilter id={id} filter={filter} />)}>Save filter</button></>}
      </div>
      {!!saved.data?.length && (
        <div className="chips" role="group" aria-label="Saved filters">
          {saved.data.map((f) => <span className="chip" key={f.id}><button onClick={() => set(f.query)}>{f.name}</button><button aria-label={`Delete the filter ${f.name}`} onClick={() => remove(f)}><Icon name="x" /></button></span>)}
        </div>
      )}
    </>
  );
}
