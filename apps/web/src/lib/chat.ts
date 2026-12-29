import type { FoundMessage, Message } from './types';

/** The address of one message. The conversation scrolls to it, and opens its thread when it is in one. */
export const messageHref = (m: Pick<FoundMessage, 'id' | 'channelId' | 'threadId'>) => `/app/chat/${m.channelId}?${new URLSearchParams({ ...(m.threadId ? { thread: m.threadId } : {}), m: m.id })}`;

/** Changes the address without loading the page again. Null takes a value out. */
export function setParams(values: Record<string, string | null>, how: 'push' | 'replace' = 'push') {
  const next = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(values)) if (v === null) next.delete(k); else next.set(k, v);
  history[how === 'push' ? 'pushState' : 'replaceState'](null, '', `${location.pathname}${next.size ? `?${next}` : ''}`);
}

type Cached = Message | Message[] | { pages: { items: Message[]; more: boolean }[] } | undefined;
/** Changes one message wherever it is kept: the conversation, a thread, the pins or on its own. */
export function patchMessage(data: Cached, id: string, change: (m: Message) => Message): Cached {
  const one = (m: Message) => (m.id === id ? change(m) : m);
  if (!data) return data;
  if (Array.isArray(data)) return data.map(one);
  if ('pages' in data) return { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.map(one) })) };
  return one(data);
}
/** Adds my reaction, or takes it back. */
export function toggleReaction(m: Message, emoji: string, me: string): Message {
  const had = m.reactions.find((r) => r.emoji === emoji);
  if (!had) return { ...m, reactions: [...m.reactions, { emoji, userIds: [me] }] };
  const userIds = had.userIds.includes(me) ? had.userIds.filter((u) => u !== me) : [...had.userIds, me];
  return { ...m, reactions: m.reactions.map((r) => (r === had ? { emoji, userIds } : r)).filter((r) => r.userIds.length) };
}
/** "Asha, Ravi and 3 others" */
export function namesOf(names: string[], most = 3): string {
  const shown = names.length > most ? names.slice(0, most - 1) : names;
  const rest = names.length - shown.length;
  const all = rest ? [...shown, `${rest} others`] : shown;
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : (all[0] ?? '');
}
