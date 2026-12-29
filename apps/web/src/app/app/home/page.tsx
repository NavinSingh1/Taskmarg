'use client';
import { useActivity } from '@/hooks/queries';
import { useSpace } from '@/hooks/space';
import { useTitle } from '@/hooks/title';
import { ClockButton } from '@/components/app/clock';
import { HomeView } from '@/components/app/home';

export default function HomePage() {
  useTitle('Home');
  return <HomeView activity={useActivity(useSpace().id).data} actions={<ClockButton className="phoneonly" />} />;
}
