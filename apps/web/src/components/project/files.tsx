'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useProjectFiles } from '@/hooks/queries';
import { nameOf, useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import { ago } from '@/lib/dates';
import { fileSize } from '@/lib/tasks';
import type { Project } from '@/lib/types';
import { Avatar, Problem, Skeleton } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { useUi } from '@/components/ui/overlay';

export function ProjectFiles({ project }: { project: Project }) {
  const space = useSpace();
  const client = useQueryClient();
  const { fail, toast } = useUi();
  const { data, error, refetch } = useProjectFiles(space.id, project.id);
  if (error) return <Problem error={error} retry={refetch} />;
  if (!data) return <Skeleton />;
  if (!data.length) return <div className="panel empty"><b>No files yet</b>Files attached to tasks in this project are collected here.</div>;
  const remove = async (id: string) => { try { await api.delete(`/workspaces/${space.id}/files/${id}`); await client.invalidateQueries({ queryKey: ['ws', space.id] }); toast('File deleted'); } catch (e) { fail(e); } };
  return (
    <div className="panel scroll">
      <table>
        <thead><tr><th>Name</th><th className="hidem">Task</th><th className="hidem">Added by</th><th>Size</th><th className="hidem">Added</th><th><span className="sr">Delete</span></th></tr></thead>
        <tbody>
          {data.map((f) => (
            <tr key={f.id}>
              <td><a className="row" href={`/api/v1/workspaces/${space.id}/files/${f.id}`} download={f.fileName}><Icon name="file" /><b style={{ overflowWrap: 'anywhere', fontWeight: 650 }}>{f.fileName}</b></a></td>
              <td className="hidem"><button className="link" onClick={() => space.act.open(f.task.id)}>{f.task.title}</button></td>
              <td className="hidem"><span className="row"><Avatar person={space.person(f.uploaderId) ?? { name: 'Former member' }} size="s" />{nameOf(space, f.uploaderId ?? 'gone')}</span></td>
              <td className="num" style={{ whiteSpace: 'nowrap' }}>{fileSize(f.size)}</td><td className="hidem">{ago(f.createdAt)}</td>
              <td>{(space.manages(project) || f.uploaderId === space.me.id) && <button className="btn ghost icon" aria-label={`Delete ${f.fileName}`} onClick={() => remove(f.id)}><Icon name="trash" /></button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
