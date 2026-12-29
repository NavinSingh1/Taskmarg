import type { Metadata } from 'next';
import { Welcome } from '@/components/site/welcome';

export const metadata: Metadata = { title: 'Set up your workspace' };
export default function WelcomePage() { return <Welcome />; }
