'use client';
import { useMemo } from 'react';
import { useSpace } from '@/hooks/space';
import { Icon } from '@/components/ui/icon';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A link, without the full stop or bracket that ends the sentence around it. */
const LINK = 'https?://[^\\s<>"]*[^\\s<>"\'.,;:!?)\\]]';
const CALL = /^https:\/\/([^/]+)\/(?:Taskmarg|Trestle)-[0-9a-f-]{36}$/; // calls started before the app was renamed say Trestle

/** Turns task codes I can open into links names after @ into mentions, and web addresses into links. Everything else stays plain text. */
export function MessageText({ text }: { text: string }) {
  const { tasks, people, act } = useSpace();
  const parts = useMemo(() => {
    const names = people.map((p) => escape(p.name)).sort((a, b) => b.length - a.length);
    return text.split(new RegExp(`(${LINK}|\\b[A-Z][A-Z0-9]{2}-\\d+\\b|@(?:${names.join('|')}))`, 'g'));
  }, [text, people]);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part;
        if (part.startsWith('@')) return <b key={i} className="at">{part}</b>;
        if (/^https?:/.test(part)) {
          const call = CALL.exec(part);
          return <a key={i} className={call ? 'tlink' : 'mlink'} href={part} target="_blank" rel="noopener noreferrer">{call ? <><Icon name="video" />Join the call on {call[1]}</> : part}</a>;
        }
        const task = tasks.find((t) => t.code === part);
        return task ? <button key={i} type="button" className="tlink" onClick={() => act.open(task.id)}><Icon name="check" />{task.title}</button> : part;
      })}
    </>
  );
}
