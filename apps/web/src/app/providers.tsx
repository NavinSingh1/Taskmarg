'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { retry } from '@/hooks/queries';
import { UiProvider } from '@/components/ui/overlay';

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry, staleTime: 15_000, refetchOnWindowFocus: true } } }));
  return <QueryClientProvider client={client}><UiProvider>{children}</UiProvider></QueryClientProvider>;
}
