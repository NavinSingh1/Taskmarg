'use client';
import { planHas } from '@trestle/shared';
import { useAudit } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { ago } from '@/lib/dates';
import { UpgradeNote } from '@/components/app/upgrade';
import { Empty, Panel, Problem, Skeleton } from '@/components/ui/bits';

const ACTIONS: Record<string, string> = {
  'project.created': 'Created a project', 'project.deleted': 'Deleted a project', 'project.lead_changed': 'Changed a project lead', 'task.deleted': 'Deleted a task',
  'member.invited': 'Invited a person', 'member.role_changed': 'Changed a role', 'member.removed': 'Removed a person', 'workspace.renamed': 'Renamed the workspace',
  'attendance.corrected': 'Corrected attendance', 'billing.plan_changed': 'Changed the plan', 'billing.cancelled': 'Cancelled the plan', 'slack.connected': 'Connected Slack', 'slack.disconnected': 'Disconnected Slack',
};

export function AuditLog() {
  const { id, plan } = useSpace();
  const allowed = planHas(plan, 'audit');
  const { data, error, refetch } = useAudit(id, allowed);
  if (!allowed) return <UpgradeNote what="The audit log" plan="Business" />;
  if (error) return <Problem error={error} retry={refetch} />;
  if (!data) return <Skeleton />;
  return (
    <Panel title="Audit log">
      {data.length ? <div className="scroll"><table><thead><tr><th>Who</th><th>What</th><th>Details</th><th>When</th></tr></thead><tbody>{data.map((a) => <tr key={a.id}><td>{a.actorName}</td><td>{ACTIONS[a.action] ?? a.action}</td><td>{a.detail}</td><td style={{ whiteSpace: 'nowrap' }}>{ago(a.createdAt)}</td></tr>)}</tbody></table></div>
        : <Empty>Changes to people, roles, projects and billing are listed here.</Empty>}
    </Panel>
  );
}
