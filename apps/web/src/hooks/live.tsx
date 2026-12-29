'use client';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { type Socket, io } from 'socket.io-client';
import { keys } from './queries';

type LiveEvent = { type: 'project'; projectId: string } | { type: 'workspace' } | { type: 'notification' } | { type: 'message'; channelId: string } | { type: 'read'; channelId: string } | { type: 'channels' } | { type: 'attendance' } | { type: 'removed' };
interface Live { online: Set<string>; typing: Record<string, string>; connected: boolean; sendTyping: (channelId: string) => void }

const LiveContext = createContext<Live>({ online: new Set(), typing: {}, connected: true, sendTyping: () => {} });
export const useLive = () => useContext(LiveContext);

/** Keeps the screen up to date. Events only say what changed; the data itself is loaded through the API, with its permission checks. */
export function LiveProvider({ ws, children }: { ws: string; children: ReactNode }) {
  const client = useQueryClient();
  const socket = useRef<Socket | null>(null);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [typing, setTyping] = useState<Record<string, string>>({});
  const [connected, setConnected] = useState(true);

  useEffect(() => {
    const s = io(process.env.NEXT_PUBLIC_LIVE_URL!, { withCredentials: true, auth: { workspaceId: ws }, transports: ['websocket', 'polling'] });
    socket.current = s;
    const timers: Record<string, ReturnType<typeof setTimeout>> = {};
    const stop = (id: string) => setTyping((t) => { const { [id]: _gone, ...rest } = t; return rest; });
    let lost: ReturnType<typeof setTimeout> | undefined;
    let first = true;

    s.on('connect', () => {
      clearTimeout(lost);
      setConnected(true);
      if (!first) void client.invalidateQueries({ queryKey: keys.ws(ws) }); // catch up on what was missed
      first = false;
    });
    s.on('disconnect', () => { clearTimeout(lost); lost = setTimeout(() => setConnected(false), 4000); });
    s.on('presence', (ids: string[]) => setOnline(new Set(ids)));
    s.on('typing', ({ channelId, name }: { channelId: string; name: string }) => {
      setTyping((t) => ({ ...t, [channelId]: name }));
      clearTimeout(timers[channelId]);
      timers[channelId] = setTimeout(() => stop(channelId), 3000);
    });
    s.on('live', (e: LiveEvent) => {
      const refresh = (...key: string[]) => void client.invalidateQueries({ queryKey: ['ws', ws, ...key] });
      if (e.type === 'project') ['tasks', 'task', 'page', 'activity', 'reports', 'workload', 'files'].forEach((k) => refresh(k));
      else if (e.type === 'workspace') refresh();
      else if (e.type === 'notification') refresh('notices');
      else if (e.type === 'message') { refresh('channels'); refresh('messages', e.channelId); refresh('reads', e.channelId); stop(e.channelId); }
      else if (e.type === 'attendance') refresh('attendance');
      else if (e.type === 'channels') refresh('channels');
      else if (e.type === 'read') refresh('reads', e.channelId);
      else void client.invalidateQueries({ queryKey: ['me'] });
    });
    return () => { clearTimeout(lost); Object.values(timers).forEach(clearTimeout); s.disconnect(); socket.current = null; };
  }, [client, ws]);

  const value = useMemo(() => {
    let last = 0;
    return { online, typing, connected, sendTyping: (id: string) => { if (Date.now() - last > 1500) { last = Date.now(); socket.current?.emit('typing', id); } } };
  }, [online, typing, connected]);
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}
