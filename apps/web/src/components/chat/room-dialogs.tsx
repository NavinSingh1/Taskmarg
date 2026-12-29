'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { keys } from '@/hooks/queries';
import type { Space } from '@/hooks/space';
import { api } from '@/lib/api';
import type { Channel } from '@/lib/types';
import { Avatar, messageOf } from '@/components/ui/bits';
import { Field, FormError, useForm } from '@/components/ui/form';
import { Icon } from '@/components/ui/icon';
import { Confirm, ModalHead, useUi } from '@/components/ui/overlay';

/** Starts a group conversation, or changes one that is already there. */
export function GroupDialog({ space, channel }: { space: Space; channel?: Channel }) {
  const { close, toast, modal } = useUi();
  const client = useQueryClient();
  const router = useRouter();
  const path = `/workspaces/${space.id}/channels`;
  const before = channel?.memberIds ?? [];
  const [chosen, setChosen] = useState(() => new Set(before));
  const runs = !channel || channel.ownerId === space.me.id;
  const others = space.people.filter((p) => p.id !== space.me.id);
  const toggle = (id: string) => setChosen((now) => { const next = new Set(now); if (!next.delete(id)) next.add(id); return next; });
  const refresh = () => client.invalidateQueries({ queryKey: keys.channels(space.id) });
  const f = useForm({
    check: (v) => (v.name ? undefined : { name: 'Give the group a name.' }),
    send: async (v) => {
      if (![...chosen].some((id) => id !== space.me.id)) { f.setError('Choose at least one other person.'); return; }
      if (channel) {
        await api.patch(`${path}/${channel.id}/group`, { name: v.name, add: [...chosen].filter((id) => !before.includes(id)), remove: before.filter((id) => !chosen.has(id)) });
        await refresh();
        close();
        toast('Group saved');
      } else {
        const { id } = await api.post<{ id: string }>(`${path}/group`, { name: v.name, userIds: [...chosen] });
        await refresh();
        close();
        router.push(`/app/chat/${id}`);
      }
    },
  });
  const leave = () => modal(
    <Confirm title={`Leave ${channel!.name}?`} action="Leave group" run={async () => { await api.post(`${path}/${channel!.id}/leave`); router.push('/app/chat'); await refresh(); toast(`You left ${channel!.name}`); }}>
      <p>{before.length > 1 ? 'You stop getting its messages. Someone in the group can add you again.' : 'You are the last person here, so the group and its messages are deleted for good.'}</p>
    </Confirm>,
  );
  return (
    <>
      <ModalHead>{channel ? 'Group settings' : 'New group'}</ModalHead>
      <form {...f.form} className="gap" style={{ gap: 16 }}>
        <Field label="Group name" error={f.fields.name}>{(p) => <input {...p} className="in" name="name" maxLength={60} defaultValue={channel?.name} data-autofocus />}</Field>
        <fieldset className="pickpeople">
          <legend>People</legend>
          {others.map((p) => <label key={p.id}><input type="checkbox" checked={chosen.has(p.id)} disabled={!runs && before.includes(p.id)} onChange={() => toggle(p.id)} /><Avatar person={p} size="s" /><span className="trunc">{p.name}</span><span className="small muted trunc push">{p.jobTitle}</span></label>)}
          {!others.length && <p className="small muted">Invite teammates in Settings first.</p>}
        </fieldset>
        <p className="small muted">Only the people in the group can read it. Founders and admins cannot.{!runs && ' Only the person who runs this group can take people out.'}</p>
        <FormError>{f.error}</FormError>
        <div className="row"><button className="btn main" disabled={f.busy}>{channel ? 'Save' : 'Start group'}</button>{channel && <button type="button" className="btn danger push" onClick={leave}><Icon name="out" />Leave group</button>}</div>
      </form>
    </>
  );
}

/** "What did I miss?" The summary is asked for once, when the dialog opens. */
export function SummaryDialog({ ws, channel, since }: { ws: string; channel: Channel; since: string | null }) {
  const { close } = useUi();
  const [answer, setAnswer] = useState<{ text: string; count: number; missed: number } | null>(null);
  const [error, setError] = useState('');
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    api.post<{ text: string; count: number; missed: number }>(`/workspaces/${ws}/channels/${channel.id}/summary`, since ? { since } : {}).then(setAnswer, (e) => setError(messageOf(e)));
  }, [ws, channel.id, since]);
  return (
    <>
      <ModalHead>What did I miss?</ModalHead>
      <div aria-live="polite">
        {error ? <p className="late" role="alert">{error}</p> : !answer ? <div className="grid gap-4" role="status" aria-label="Reading the messages">{[90, 75, 82].map((w, i) => <span key={i} className="sk" style={{ height: 22, width: `${w}%` }} />)}</div> : (
          <>
            {answer.count > 0 && <p className="small muted" style={{ marginBottom: 8 }}>{answer.missed ? `${answer.missed} new in ${channel.name}` : `Nothing new. Here are the latest messages in ${channel.name}`}</p>}
            <p style={{ whiteSpace: 'pre-wrap' }}>{answer.text}</p>
          </>
        )}
      </div>
      <p className="small muted">Written by AI from the messages in this conversation. It can make mistakes.</p>
      <div><button className="btn" onClick={close} data-autofocus>Close</button></div>
    </>
  );
}
