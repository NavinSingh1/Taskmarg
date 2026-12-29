'use client';
import { Component, type ReactNode, createRef } from 'react';
import { calm } from '@/lib/motion';

type Spots = Map<string, DOMRect>;

/** Slides every [data-flip] element inside from where it was to where it is after a change. */
export class Flip extends Component<{ children: ReactNode; className?: string }, object, Spots> {
  private readonly root = createRef<HTMLDivElement>();

  private measure(): Spots {
    const spots: Spots = new Map();
    this.root.current?.querySelectorAll<HTMLElement>('[data-flip]').forEach((e) => { const b = e.getBoundingClientRect(); if (b.width) spots.set(e.dataset.flip!, b); });
    return spots;
  }
  override getSnapshotBeforeUpdate() { return this.measure(); }
  override componentDidUpdate(_p: unknown, _s: unknown, before: Spots) {
    if (calm()) return;
    this.root.current?.querySelectorAll<HTMLElement>('[data-flip]').forEach((e) => {
      const a = before.get(e.dataset.flip!);
      if (!a) return;
      const b = e.getBoundingClientRect();
      const [x, y] = [a.left - b.left, a.top - b.top];
      if (b.width && Math.abs(x) + Math.abs(y) > 2) e.animate({ transform: [`translate(${x}px,${y}px)`, 'none'] }, { duration: e.dataset.flip!.startsWith('now') ? 900 : 420, easing: 'cubic-bezier(.2,.9,.25,1)' });
    });
  }
  override render() { return <div ref={this.root} className={this.props.className ?? 'contents'}>{this.props.children}</div>; }
}
