'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { keys } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import type { Channel, Message } from '@/lib/types';
import { useUi } from '@/components/ui/overlay';
import type { Sending } from './message-list';

/** Sends a message to the conversation, or to one thread in it, and shows it while it is on its way. */
export function useSend(channel: Channel, threadId?: string) {
  const { id: ws } = useSpace();
  const client = useQueryClient();
  const { fail } = useUi();
  const [sending, setSending] = useState<Sending | null>(null);
  const send = async (body: string, files: File[], answering?: Message | null) => {
    const path = `/workspaces/${ws}/channels/${channel.id}/messages`;
    const place = { ...(threadId ? { threadId } : {}), ...(answering ? { replyToId: answering.id } : {}) };
    setSending({ body, at: new Date().toISOString(), count: files.length, answering });
    try {
      if (files.length) {
        const form = new FormData();
        Object.entries({ ...(body ? { body } : {}), ...place }).forEach(([k, v]) => form.set(k, v));
        files.forEach((f) => form.append('files', f));
        await api.post(`${path}/files`, form);
      } else await api.post(path, { body, ...place });
      await client.invalidateQueries({ queryKey: keys.messages(ws, channel.id) });
      void client.invalidateQueries({ queryKey: keys.channels(ws) });
      return true;
    } catch (e) { fail(e); return false; } finally { setSending(null); }
  };
  return { send, sending };
}
