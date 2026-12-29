import type { Metadata } from 'next';
import { Invite } from '@/components/site/invite';

export const metadata: Metadata = { title: 'Join a workspace', referrer: 'no-referrer', robots: { index: false } };
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) { return <Invite token={(await params).token} />; }
