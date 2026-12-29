import { Chat } from '@/components/chat/chat';

export default async function ChatPage({ params }: { params: Promise<{ id?: string[] }> }) {
  return <Chat channelId={(await params).id?.[0]} />;
}
