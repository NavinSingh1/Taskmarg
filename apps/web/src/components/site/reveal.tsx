'use client';
import { type ReactNode, useEffect, useRef } from 'react';
import { calm } from '@/lib/motion';

/** Parts of the page settle into place the first time they are seen. Without JavaScript they are simply there. */
export function Reveal({ children, select }: { children: ReactNode; select: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (calm()) return;
    const list = [...ref.current!.querySelectorAll<HTMLElement>(select)];
    // Things side by side arrive one after another.
    list.forEach((e) => { const i = e.parentElement ? [...e.parentElement.children].filter((c) => list.includes(c as HTMLElement)).indexOf(e) : 0; e.style.setProperty('--rv', String(Math.max(0, i))); });
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('seen'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
    list.forEach((e) => { if (e.getBoundingClientRect().top > innerHeight) e.classList.add('rv'); else e.classList.add('seen'); seen.observe(e); });
    return () => seen.disconnect();
  }, [select]);
  return <div ref={ref}>{children}</div>;
}
