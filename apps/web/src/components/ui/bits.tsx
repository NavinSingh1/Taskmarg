import { APP_NAME, PRIORITY_LABEL, ROLE_LABEL, type Role, STATUSES, STATUS_LABEL, type TaskStatus, textOn } from '@trestle/shared';
import type { CSSProperties, ReactNode } from 'react';
import { ApiError } from '@/lib/api';
import { nearby, plural } from '@/lib/dates';
import { type Pace, daysLate, isLate } from '@/lib/tasks';
import type { Project, Task } from '@/lib/types';
import { Icon } from './icon';

/** Small pieces used on every screen. */
export const vars = (v: Record<`--${string}`, string | number>, rest: CSSProperties = {}) => ({ ...v, ...rest }) as CSSProperties;
export const projectVars = (p: Pick<Project, 'color'>, rest: CSSProperties = {}) => vars({ '--c': p.color, '--on': textOn(p.color) }, rest);

const LABEL_COLOR: Record<string, string> = { Planning: '#2733E6', Content: '#FF8A1F', Design: '#FF5FA2', Engineering: '#00B3CC', Quality: '#7A35E8', Research: '#00835B' };
const ROLE_COLOR: Record<Role, string> = { FOUNDER: '#9A3412', HR: '#00835B', ADMIN: '#2733E6', MANAGER: '#7A35E8', TEAM_LEAD: '#FF8A1F', EMPLOYEE: '#00B3CC' };
export const roleColor = (role: Role) => ROLE_COLOR[role];

export const Brand = () => (
  <span className="brand">
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#2733E6" />
      <path d="M8 10h9M12 16h12M8 22h7" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M20 22h4" stroke="#FFCB1F" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
    <span>{APP_NAME}</span>
  </span>
);

const initials = (name: string) => { const w = name.trim().split(/\s+/); return ((w[0]?.[0] ?? '') + (w.length > 1 ? w.at(-1)![0] : '')).toUpperCase(); };
/** `person` undefined means nobody is assigned. */
export const Avatar = ({ person, size = '', className = '' }: { person?: { name: string; color?: string } | null; size?: '' | 's' | 'l'; className?: string }) =>
  person ? <span className={`av ${size} ${className}`} title={person.name} style={vars({ '--c': person.color ?? '#8A91B8' })} aria-hidden="true">{initials(person.name)}</span>
    : <span className={`av no ${size} ${className}`} title="Not assigned" />;

export const KeyBox = ({ project, small }: { project: Pick<Project, 'color' | 'key'>; small?: boolean }) => <span className={`key ${small ? 's' : ''}`} style={{ background: project.color, color: textOn(project.color) }} aria-hidden="true">{project.key[0]}</span>;
export const LabelTag = ({ label }: { label: string }) => <span className="tag" style={vars({ '--c': LABEL_COLOR[label] ?? '#8A91B8' })}>{label}</span>;
export const RoleTag = ({ role }: { role: Role }) => <span className="tag role" style={vars({ '--c': ROLE_COLOR[role] })}>{ROLE_LABEL[role]}</span>;
export const StatusDot = ({ status }: { status: TaskStatus }) => <i className={`dot s${STATUSES.indexOf(status)}`} />;
export const StatusText = ({ status }: { status: TaskStatus }) => <span className="st"><StatusDot status={status} />{STATUS_LABEL[status]}</span>;
export const PriorityBars = ({ priority }: { priority: number }) => (priority ? <span className={`pr p${priority}`} role="img" aria-label={`${PRIORITY_LABEL[priority]} priority`} title={`${PRIORITY_LABEL[priority]} priority`}><i /><i /><i /></span> : null);
export const DueText = ({ task }: { task: Pick<Task, 'due' | 'status'> }) => (isLate(task) ? <span className="late">{plural(daysLate(task), 'day')} late</span> : <span className="muted">{nearby(task.due)}</span>);

/** Filled by finished tasks, with a tick where the plan says it should be today. */
export const ProgressLine = ({ total, done, expected, color }: { total: number; done: number; expected: number; color: string }) => (
  <div className="ln" style={vars({ '--c': color })} role="img" aria-label={`${done} of ${total} tasks done, ${expected} expected by today`}>
    <b style={{ width: `${total ? (done / total) * 100 : 0}%` }} /><i style={{ left: `${total ? (expected / total) * 100 : 0}%` }} />
  </div>
);
export const PaceText = ({ pace }: { pace: Pace }) => <span className={pace.late ? 'late' : ''}>{pace.text}</span>;

export const Switch = ({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (on: boolean) => void; disabled?: boolean }) => <button type="button" className="sw" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} />;

export const PageHead = ({ title, children, actions }: { title: ReactNode; children?: ReactNode; actions?: ReactNode }) => (
  <div className="head"><div style={{ flex: 1, minWidth: 'min(100%,200px)' }}><h1>{title}</h1>{children && <p>{children}</p>}</div>{actions && <div className="row wrap">{actions}</div>}</div>
);
export const Panel = ({ title, action, children, className = '' }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`panel ${className}`}>{title && <header><h2>{title}</h2>{action}</header>}{children}</section>
);
export const Empty = ({ title, children, icon }: { title?: string; children?: ReactNode; icon?: ReactNode }) => <div className="empty">{icon}{title && <b>{title}</b>}{children}</div>;

export const Skeleton = ({ rows = 5, className = 'panel pad' }: { rows?: number; className?: string }) => (
  <div className={`${className} grid gap-4`} role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <span key={i} className="sk" style={{ height: 22, width: `${92 - ((i * 17) % 40)}%` }} />)}</div>
);
export const messageOf = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
export const Problem = ({ error, retry }: { error: unknown; retry?: () => void }) => (
  <div className="panel empty" role="alert"><b>This could not be loaded</b><span>{messageOf(error)}</span>{retry && <button className="btn main" onClick={retry}>Try again</button>}</div>
);
export const Locked = ({ title, children }: { title: string; children: ReactNode }) => <div className="panel empty"><span className="hash big"><Icon name="lock" /></span><b>{title}</b>{children}</div>;
