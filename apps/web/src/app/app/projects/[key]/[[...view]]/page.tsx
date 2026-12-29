import { ProjectPage } from '@/components/project/project-page';

export default async function Page({ params }: { params: Promise<{ key: string; view?: string[] }> }) {
  const { key, view } = await params;
  return <ProjectPage projectKey={decodeURIComponent(key)} view={view?.[0] ?? 'board'} />;
}
