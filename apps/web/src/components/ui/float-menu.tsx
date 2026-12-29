'use client';
import { type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './icon';

/** A button that opens a menu above everything else, so a scrolling list never cuts it off. */
export function FloatMenu({ label, icon, className, children }: { label: string; icon: IconName; className: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={button} type="button" className={className} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={icon} /></button>
      {open && createPortal(<Panel anchor={button} label={label} close={() => setOpen(false)}>{children}</Panel>, document.body)}
    </>
  );
}

function Panel({ anchor, label, close, children }: { anchor: { current: HTMLButtonElement | null }; label: string; close: () => void; children: (close: () => void) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(close);
  useEffect(() => { done.current = close; });
  useLayoutEffect(() => {
    const el = box.current!;
    const at = anchor.current!.getBoundingClientRect();
    el.showPopover();
    el.style.left = `${Math.max(8, Math.min(at.right - el.offsetWidth, innerWidth - el.offsetWidth - 8))}px`;
    const below = at.bottom + 6;
    el.style.top = `${below + el.offsetHeight < innerHeight - 8 ? below : Math.max(8, at.top - el.offsetHeight - 6)}px`;
    el.querySelector<HTMLElement>('button')?.focus();
  }, [anchor]);
  useEffect(() => {
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node) && !anchor.current?.contains(e.target as Node)) done.current(); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('scroll', away, true);
    window.addEventListener('resize', away);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('scroll', away, true); window.removeEventListener('resize', away); };
  }, [anchor]);
  const back = () => { close(); anchor.current?.focus(); };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); back(); return; }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...box.current!.querySelectorAll<HTMLElement>('button')];
    all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus();
  };
  return <div ref={box} popover="manual" className="menu floatmenu" role="menu" aria-label={label} onKeyDown={keys}>{children(close)}</div>;
}
export const MenuItem = ({ icon, children, onClick, danger }: { icon: IconName; children: ReactNode; onClick: () => void; danger?: boolean }) => <button type="button" role="menuitem" className={danger ? 'danger' : ''} onClick={onClick}><Icon name={icon} />{children}</button>;
