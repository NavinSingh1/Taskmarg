'use client';
import { useEffect, useRef } from 'react';
import { calm } from '@/lib/motion';

interface Bar { x: number; w: number; p: number; v: number; hot: number; tick: number; color: string | null }
interface Row { y: number; speed: number; bars: Bar[] }

const ROW = 62;
const H = 34;
const between = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Animated background: a quiet schedule. Task bars drift past, fill up and get ticked off, and the ones near the pointer brighten.
 * It stands still for people who prefer less motion, while paused, and while it is off the screen.
 */
export function Drift({ tone = 'sun', playing = true }: { tone?: 'sun' | 'blue'; playing?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const run = useRef(playing);
  useEffect(() => { run.current = playing; }, [playing]);

  useEffect(() => {
    const c = ref.current!;
    const host = c.parentElement!;
    const g = c.getContext('2d')!;
    const foot = tone === 'blue';
    const [base, fill] = foot ? ['#4450F2', '#1C27B8'] : ['#FFDD63', '#F6B800'];
    const colors = [foot ? '#FFCB1F' : '#2733E6', '#FF5FA2', '#00B3CC', '#FF8A1F', '#7A35E8', '#00835B'];
    let [w, h, small] = [0, 0, false];
    let rows: Row[] = [];
    const pointer = { x: -999, y: -999, toX: -999, toY: -999 };
    const bar = (x: number): Bar => ({ x, w: between(small ? 80 : 120, small ? 190 : 330), p: between(0, 0.7), v: between(0.03, 0.07), hot: 0, tick: 0, color: Math.random() < 0.42 ? colors[Math.floor(Math.random() * 6)]! : null });

    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      w = c.clientWidth;
      h = c.clientHeight;
      small = w < 800;
      c.width = w * d;
      c.height = h * d;
      g.setTransform(d, 0, 0, d, 0, 0);
      rows = Array.from({ length: Math.ceil(h / ROW) + 1 }, (_, i) => {
        const bars: Bar[] = [];
        for (let x = between(-260, 0); x < w + 200;) { const b = bar(x); bars.push(b); x += b.w + between(46, 170); }
        return { y: i * ROW + (foot ? 18 : small ? 78 : 92), speed: (i % 2 ? -1 : 1) * between(9, 20), bars };
      });
    };
    const pill = (b: Bar, y: number) => { g.beginPath(); g.roundRect(b.x, y, b.w, H, 9); };
    const clamp = (v: number) => Math.min(1, Math.max(0, v));

    const drawBar = (r: Row, b: Bar) => {
      const middle = b.x + b.w / 2;
      const near = Math.max(0, 1 - Math.hypot(Math.max(0, Math.abs(middle - pointer.x) - b.w / 2), r.y + H / 2 - pointer.y) / 150);
      b.hot += (near - b.hot) * 0.12;
      // Full strength at the sides, faint behind the words.
      const side = Math.abs(middle - w / 2) / (w / 2);
      const edge = small ? 0 : foot ? clamp((middle / w - 0.6) / 0.14) : clamp((side + (r.y > h * 0.5 ? 0.25 : 0) - 0.8) / 0.16);
      const y = r.y - b.hot * 5;
      g.globalAlpha = Math.min(1, (small ? 0.34 : 0.3) + 0.7 * edge + b.hot * 0.35);
      pill(b, y);
      g.fillStyle = base!;
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = fill!;
      g.fillRect(b.x, y, b.w * b.p, H);
      if (b.color) { g.globalAlpha *= edge; g.fillStyle = b.color; g.fillRect(b.x, y, b.w * b.p, H); }
      g.restore();
      if (b.tick && edge > 0.02) {
        g.globalAlpha = edge;
        const [tx, ty, k] = [b.x + b.w - 19, y + H / 2, 1 - (1 - b.tick) ** 3];
        g.beginPath(); g.arc(tx, ty, 9 * k, 0, 7); g.fillStyle = '#fff'; g.fill();
        g.beginPath(); g.moveTo(tx - 4 * k, ty); g.lineTo(tx - k, ty + 3.2 * k); g.lineTo(tx + 4.2 * k, ty - 3 * k);
        g.strokeStyle = '#10133A'; g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; g.stroke();
      }
      g.globalAlpha = 1;
    };
    const draw = (dt: number) => {
      g.clearRect(0, 0, w, h);
      pointer.x += (pointer.toX - pointer.x) * 0.12;
      pointer.y += (pointer.toY - pointer.y) * 0.12;
      g.fillStyle = 'rgba(16,19,58,.045)';
      for (let x = (w / 2) % 96; x < w; x += 96) g.fillRect(x, 0, 1, h);
      for (const r of rows) {
        for (const b of r.bars) {
          b.x += r.speed * dt;
          b.p += b.v * dt;
          if (b.p >= 1) { b.p = 1; b.tick = Math.min(1, b.tick + dt * 3); }
          drawBar(r, b);
        }
        // Bars that left the screen come back on the other side.
        for (const [i, b] of r.bars.entries()) {
          if (r.speed > 0 ? b.x <= w + 40 : b.x + b.w >= -40) continue;
          const n = bar(0);
          n.p = between(0, 0.35);
          n.x = r.speed > 0 ? Math.min(...r.bars.map((q) => q.x)) - n.w - between(46, 170) : Math.max(...r.bars.map((q) => q.x + q.w)) + between(46, 170);
          r.bars[i] = n;
        }
      }
    };

    size();
    draw(0);
    if (calm()) return;
    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const b = c.getBoundingClientRect();
      if (pointer.toX < -900) { pointer.x = e.clientX - b.left; pointer.y = e.clientY - b.top; }
      pointer.toX = e.clientX - b.left;
      pointer.toY = e.clientY - b.top;
    };
    const leave = () => { pointer.toX = pointer.toY = -999; };
    host.addEventListener('pointermove', enter);
    host.addEventListener('pointerleave', leave);
    let last = performance.now();
    let frame = requestAnimationFrame(function step(t) {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (c.clientWidth !== w || Math.abs(c.clientHeight - h) > 90) { size(); draw(0); }
      const b = c.getBoundingClientRect();
      if (run.current && !document.hidden && b.bottom > 0 && b.top < innerHeight) draw(dt);
      frame = requestAnimationFrame(step);
    });
    return () => { cancelAnimationFrame(frame); host.removeEventListener('pointermove', enter); host.removeEventListener('pointerleave', leave); };
  }, [tone]);
  return <canvas className="drift" ref={ref} aria-hidden="true" />;
}
