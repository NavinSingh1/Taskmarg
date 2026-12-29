'use client';
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { messageOf } from './bits';
import { Icon } from './icon';

interface Ui {
  toast: (text: string, undo?: () => void) => void;
  fail: (error: unknown) => void;
  modal: (content: ReactNode, options?: { bare?: boolean }) => void;
  close: () => void;
}
const UiContext = createContext<Ui | null>(null);
export const useUi = () => useContext(UiContext)!;

/** A native dialog: focus stays inside, Escape and a click outside close it. */
export function Dialog({ id, className, label, onClose, children }: { id: 'modal' | 'drawer'; className?: string; label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref} id={id} className={className} aria-label={label}
      onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); if (e.target === e.currentTarget && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) onClose(); }}
    >{children}</dialog>
  );
}
export function ModalHead({ children }: { children: ReactNode }) {
  const { close } = useUi();
  return <div className="row"><h2>{children}</h2><button type="button" className="btn ghost icon push" onClick={close} aria-label="Close"><Icon name="x" /></button></div>;
}

/** Asks before something that cannot be undone. */
export function Confirm({ title, children, action, run }: { title: string; children: ReactNode; action: string; run: () => Promise<unknown> }) {
  const { close, fail } = useUi();
  const [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { await run(); close(); } catch (e) { fail(e); setBusy(false); } };
  return (
    <>
      <ModalHead>{title}</ModalHead>
      <div>{children}</div>
      <div className="row"><button className="btn main" onClick={go} disabled={busy}>{action}</button><button className="btn" onClick={close} data-autofocus>Cancel</button></div>
    </>
  );
}

export function UiProvider({ children }: { children: ReactNode }) {
  const [note, setNote] = useState<{ text: string; undo?: () => void; id: number } | null>(null);
  const [box, setBox] = useState<{ content: ReactNode; bare?: boolean; id: number } | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const count = useRef(0);

  const toast = useCallback((text: string, undo?: () => void) => setNote({ text, undo, id: ++count.current }), []);
  const close = useCallback(() => setBox(null), []);
  const ui = useMemo<Ui>(() => ({ toast, close, fail: (e) => toast(messageOf(e)), modal: (content, o) => setBox({ content, bare: o?.bare, id: ++count.current }) }), [toast, close]);

  // A popover sits above open dialogs. It is reopened for each message so it ends up on top.
  useEffect(() => {
    const el = bar.current!;
    if (!note) return;
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
    const timer = setTimeout(() => setNote(null), note.undo ? 7000 : 5000);
    return () => { clearTimeout(timer); if (el.matches(':popover-open')) el.hidePopover(); };
  }, [note]);

  return (
    <UiContext.Provider value={ui}>
      {children}
      {box && <Dialog key={box.id} id="modal" label="Dialog" onClose={close}><div className={`inner ${box.bare ? 'pal' : ''}`}>{box.content}</div></Dialog>}
      <div id="toast" popover="manual" role="status" ref={bar}>{note && <><span>{note.text}</span>{note.undo && <button onClick={() => { note.undo!(); setNote(null); }}>Undo</button>}</>}</div>
      <Tip />
    </UiContext.Provider>
  );
}

/** Follows the pointer over anything with data-tip. The same facts are always available as text or on the element itself. */
function Tip() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const tip = ref.current!;
      const host = e.pointerType !== 'touch' && !e.buttons && e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tip]') : null;
      tip.hidden = !host;
      if (!host) return;
      tip.textContent = host.dataset.tip!;
      tip.style.left = `${Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)}px`;
      tip.style.top = `${Math.max(8, e.clientY - tip.offsetHeight - 10)}px`;
    };
    document.addEventListener('pointermove', move);
    return () => document.removeEventListener('pointermove', move);
  }, []);
  return <div ref={ref} className="tip" hidden aria-hidden="true" />;
}
