'use client';
import { seesAllProjects } from '@trestle/shared';
import { type FormEvent, type KeyboardEvent, type RefObject, useId, useLayoutEffect, useRef, useState } from 'react';
import { useLive } from '@/hooks/live';
import { useSpace } from '@/hooks/space';
import type { Channel, Message, Person } from '@/lib/types';
import { AttachButton, EmojiButton, PickedFiles, insertAt, usePicked } from '@/components/ui/attach';
import { Avatar } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { VoiceButton } from './voice';

/** The people a mention can reach in this conversation. */
function useAudience(channel: Channel): Person[] {
  const { people, project, me } = useSpace();
  const p = project(channel.projectId);
  if (channel.type === 'GROUP') return people.filter((x) => channel.memberIds.includes(x.id));
  if (channel.type === 'DIRECT') return people.filter((x) => x.id === channel.userId || x.id === me.id);
  if (p?.isPrivate) return people.filter((x) => p.team.includes(x.id) || seesAllProjects(x.role));
  return people;
}

/** What is typed after the last "@" before the cursor, or null when no name is being typed. */
const mentionAt = (text: string, cursor: number) => /(?:^|[\s(])@([^\s@]*(?: [^\s@]*)?)$/.exec(text.slice(0, cursor))?.[1] ?? null;

export function Composer({ channel, label, field, send, busy, answering, onCancelAnswer }: {
  channel: Channel; label: string; field: RefObject<HTMLTextAreaElement | null>; busy: boolean;
  /** Resolves to false when it did not work, so the text comes back. */
  send: (body: string, files: File[]) => Promise<boolean>;
  answering?: Message | null; onCancelAnswer?: () => void;
}) {
  const { sendTyping } = useLive();
  const audience = useAudience(channel);
  const listId = useId();
  const picked = usePicked();
  const [text, setText] = useState('');
  const [query, setQuery] = useState<string | null>(null);
  const [chosen, setChosen] = useState(0);
  const [recording, setRecording] = useState(false);

  const q = query?.toLowerCase();
  const names = q === undefined || audience.some((p) => p.name.toLowerCase() === q) ? [] : audience.filter((p) => p.name.toLowerCase().startsWith(q) || p.name.toLowerCase().split(' ').some((w) => w.startsWith(q))).slice(0, 6);
  const at = Math.min(chosen, names.length - 1);

  // The box grows with the text, up to the height the stylesheet allows.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [text, field, recording]);

  const look = () => { const el = field.current; if (el) { setQuery(mentionAt(el.value, el.selectionStart)); setChosen(0); } };
  const mention = (p: Person) => {
    const el = field.current!;
    const start = el.selectionStart - (query?.length ?? 0);
    const next = `${el.value.slice(0, start)}${p.name} ${el.value.slice(el.selectionStart)}`;
    const cursor = start + p.name.length + 1;
    setText(next);
    setQuery(null);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(cursor, cursor); });
  };
  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    const body = text.trim();
    const { files } = picked;
    if ((!body && !files.length) || busy) return;
    setText('');
    setQuery(null);
    picked.clear();
    if (!(await send(body, files))) { setText((now) => now || body); picked.add(files); }
  };
  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (names.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setChosen((at + (e.key === 'ArrowDown' ? 1 : -1) + names.length) % names.length); return; }
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') { e.preventDefault(); mention(names[at]!); return; }
      if (e.key === 'Escape') { e.preventDefault(); setQuery(null); return; }
    }
    if (e.key === 'Escape' && answering) { e.preventDefault(); onCancelAnswer?.(); return; }
    // On a phone keyboard Enter starts a new line and the button sends.
    if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(hover: none)').matches) { e.preventDefault(); void submit(); }
  };
  return (
    <div className="composewrap" {...picked.zone}>
      {answering && (
        <div className="replybar">
          <Icon name="reply" /><span className="trunc"><b>{answering.author?.name ?? 'Former member'}</b> {answering.body || answering.files[0]?.fileName}</span>
          <button type="button" className="btn ghost icon" aria-label="Stop replying" onClick={onCancelAnswer}><Icon name="x" /></button>
        </div>
      )}
      <PickedFiles files={picked.files} onRemove={picked.remove} />
      {names.length > 0 && (
        <div className="menu mentions" role="listbox" id={listId} aria-label="People to mention">
          {names.map((p, i) => <button type="button" role="option" id={`${listId}${i}`} key={p.id} tabIndex={-1} aria-selected={i === at} className={i === at ? 'on' : ''} onPointerMove={() => setChosen(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => mention(p)}><Avatar person={p} size="s" /><span className="trunc">{p.name}</span><span className="small muted trunc">{p.jobTitle}</span></button>)}
        </div>
      )}
      <form className="compose" onSubmit={submit}>
        {!recording && (
          <>
            <AttachButton onPick={picked.add} disabled={busy} />
            <EmojiButton onPick={(e) => insertAt(field.current, e, setText)} />
            <textarea
              ref={field} className="in" rows={1} autoComplete="off" maxLength={4000} placeholder={label} aria-label={label} value={text}
              aria-autocomplete="list" aria-controls={names.length ? listId : undefined} aria-activedescendant={names.length ? `${listId}${at}` : undefined}
              onPaste={picked.zone.onPaste} onKeyDown={keys} onSelect={look} onBlur={() => setQuery(null)}
              onChange={(e) => { setText(e.target.value); look(); if (e.target.value) sendTyping(channel.id); }}
            />
          </>
        )}
        {(recording || (!text.trim() && !picked.files.length)) && <VoiceButton disabled={busy} onRecording={setRecording} send={(file) => send('', [file])} />}
        {!recording && <button className="btn main" aria-label="Send" disabled={busy || (!text.trim() && !picked.files.length)}><Icon name="send" /><span className="hidem">Send</span></button>}
      </form>
    </div>
  );
}
