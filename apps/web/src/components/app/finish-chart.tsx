'use client';
import { useSmallScreen } from '@/hooks/screen';
import { short } from '@/lib/dates';
import type { Reports } from '@/lib/types';

/** Finished work against the plan, one point per week. The same numbers are available as a table. */
export function FinishChart({ report }: { report: Reports }) {
  const small = useSmallScreen();
  const { weeks } = report;
  const [W, H, left, bottom] = [small ? 340 : 720, 280, 28, 28];
  const right = small ? 72 : 78;
  const max = Math.max(1, Math.ceil(report.total / 10)) * 10;
  const x = (i: number) => left + (i / (weeks.length - 1)) * (W - left - right);
  const y = (v: number) => 12 + (1 - v / max) * (H - 12 - bottom);
  const line = (points: number[]) => points.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('');
  const done = weeks.flatMap((w) => (w.finished === null ? [] : [w.finished]));
  const planned = weeks.map((w) => w.planned);
  const now = done.length - 1;
  const last = weeks.length - 1;
  // Keep the two end labels apart when the lines finish close together.
  const doneY = y(done[now] ?? 0) + 15;
  return (
    <>
      <div className="legend" style={{ marginBottom: 12 }}><span><i />Finished</span><span><i style={{ background: 'var(--line2)' }} />Planned</span><span><i style={{ background: 'var(--ink)', width: 3, height: 15 }} />Today</span></div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Finished tasks compared with planned tasks by week. ${done[now]} finished, ${planned[now]} planned by today.`}>
        {[0, max / 2, max].map((v) => <g key={v}><line x1={left} x2={W - right} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={left - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        {weeks.map((w, i) => i % (small ? 3 : 2) === 0 && <text key={w.day} x={x(i)} y={H - 6} textAnchor="middle">{short(w.day)}</text>)}
        <line x1={x(now)} x2={x(now)} y1="8" y2={H - bottom} stroke="var(--ink)" strokeWidth="2" />
        <path d={line(planned)} fill="none" stroke="var(--line2)" strokeWidth="3" strokeLinejoin="round" />
        <path className="draw" pathLength="1" d={line(done)} fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinejoin="round" />
        <circle cx={x(now)} cy={y(done[now] ?? 0)} r="8" fill="var(--surface)" stroke="var(--accent)" strokeWidth="5" />
        <text x={x(now) + 14} y={Math.min(doneY, H - bottom - 6)} style={{ fill: 'var(--ink)', fontWeight: 650 }}>{done[now]} finished</text>
        <text x={x(last) + 8} y={y(planned[last] ?? 0) + 4}>{planned[last]} planned</text>
        {weeks.map((w, i) => <rect key={w.day} x={x(i) - (small ? 12 : 30)} y="0" width={small ? 24 : 60} height={H - bottom} fill="transparent" data-tip={`${short(w.day)}: ${w.planned} planned${w.finished === null ? '' : `, ${w.finished} finished`}`} />)}
      </svg>
    </>
  );
}
