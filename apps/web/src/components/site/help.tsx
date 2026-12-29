'use client';
import { APP_NAME } from '@trestle/shared';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { calm } from '@/lib/motion';
import { Icon } from '@/components/ui/icon';

/** Answers come from this list. No person and no AI is behind it, and the window says so. */
const TOPICS: { match: RegExp; name: string; answer: string }[] = [
  { match: /price|cost|pay|plan|free/i, name: 'Pricing', answer: 'Free covers 5 people and 3 projects. Pro is $8 per person each month, or 20% less when paid yearly.' },
  { match: /role|founder|admin|manager|lead|\bhr\b|employee|permission/i, name: 'Roles', answer: 'There are six roles. Founders and admins manage everything, HR looks after people and attendance, managers run projects, team leads run their own projects, and employees update their own tasks.' },
  { match: /chat|message|talk/i, name: 'Team chat', answer: 'Every project has its own channel, and you can message anyone directly. Type a task code to link the task.' },
  { match: /import|csv|excel|move|export/i, name: 'Importing', answer: 'Open a project, go to Overview and choose Import tasks. You can match the columns of your CSV file and check the first rows before anything is saved.' },
  { match: /log ?in|sign|account|password/i, name: 'Logging in', answer: 'Choose Create account, set a password, then name your workspace. If you forgot your password, use the link on the login page.' },
  { match: /demo|try|look/i, name: 'The demo', answer: 'Open the demo from the page footer and pick a role to see what each person can do.' },
];

export function HelpChat({ open, onOpen }: { open: boolean; onOpen: (open: boolean) => void }) {
  const [talk, setTalk] = useState<{ from: 'bot' | 'me'; text: string }[]>([{ from: 'bot', text: 'Hello. Ask about pricing, roles, chat or logging in.' }]);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { if (list.current) list.current.scrollTop = 1e6; }, [talk, open]);
  const ask = (q: string) => {
    setTalk((t) => [...t, { from: 'me', text: q }]);
    const answer = TOPICS.find((x) => x.match.test(q))?.answer ?? 'I do not have an answer for that yet. Try pricing, roles, chat, importing or logging in.';
    setTimeout(() => setTalk((t) => [...t, { from: 'bot', text: answer }]), calm() ? 0 : 500);
  };
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const q = String(new FormData(e.currentTarget).get('q')).trim(); if (!q) return; e.currentTarget.reset(); ask(q); };
  return (
    <div id="help">
      {open && (
        <section className="hbox pop" aria-label="Help chat" onKeyDown={(e) => { if (e.key === 'Escape') onOpen(false); }}>
          <header><div><b>{APP_NAME} help</b><br /><span className="small">Automatic answers</span></div><button className="push" onClick={() => onOpen(false)} aria-label="Close help"><Icon name="x" /></button></header>
          <div className="hmsgs" role="log" aria-live="polite" ref={list}>{talk.map((m, i) => <p key={i} className={m.from}>{m.text}</p>)}</div>
          <div className="hq">{TOPICS.slice(0, 5).map((t) => <button key={t.name} onClick={() => ask(t.name)}>{t.name}</button>)}</div>
          <form className="row" onSubmit={submit}><input className="in" name="q" placeholder="Ask a question" aria-label="Ask a question" autoComplete="off" maxLength={200} /><button className="btn main icon" aria-label="Send"><Icon name="send" /></button></form>
        </section>
      )}
      <button className="hbtn" onClick={() => onOpen(!open)} aria-expanded={open}><Icon name={open ? 'x' : 'chat'} /><span>{open ? 'Close' : 'Chat with us'}</span></button>
    </div>
  );
}
