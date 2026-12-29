import { Settings } from '@/components/settings/settings';

export default async function SettingsPage({ params }: { params: Promise<{ section?: string[] }> }) {
  return <Settings section={(await params).section?.[0] ?? 'profile'} />;
}
