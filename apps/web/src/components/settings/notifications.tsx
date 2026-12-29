'use client';
import { useQueryClient } from '@tanstack/react-query';
import { NOTIFICATION_LABEL, NOTIFICATION_TYPES, type NotificationPrefs, type NotificationType } from '@trestle/shared';
import { useConfig, usePrefs } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import { Problem, Skeleton, Switch } from '@/components/ui/bits';
import { useUi } from '@/components/ui/overlay';

export function Notifications() {
  const { id } = useSpace();
  const client = useQueryClient();
  const { fail } = useUi();
  const { data: config } = useConfig();
  const { data, error, refetch } = usePrefs(id);
  if (error) return <Problem error={error} retry={refetch} />;
  if (!data) return <Skeleton rows={6} />;
  const key = ['ws', id, 'prefs'];
  const set = async (type: NotificationType, channel: 'inApp' | 'email', on: boolean) => {
    client.setQueryData<NotificationPrefs>(key, (p) => p && { ...p, [type]: { ...p[type], [channel]: on } });
    try { await api.patch(`/workspaces/${id}/notifications/settings`, { type, channel, on }); } catch (e) { fail(e); await client.invalidateQueries({ queryKey: key }); }
  };
  return (
    <>
      {config?.mailIsMock && <p className="testmode">Email is in test mode. Messages are written to the server log and not sent.</p>}
      <section className="panel">
        <table>
          <thead><tr><th>Tell me when</th><th>In app</th><th>Email</th></tr></thead>
          <tbody>{NOTIFICATION_TYPES.map((t) => <tr key={t}><td>{NOTIFICATION_LABEL[t]}</td>{(['inApp', 'email'] as const).map((c) => <td key={c}><Switch on={data[t][c]} label={`${NOTIFICATION_LABEL[t]}, ${c === 'email' ? 'email' : 'in app'}`} onChange={(on) => void set(t, c, on)} /></td>)}</tr>)}</tbody>
        </table>
      </section>
    </>
  );
}
