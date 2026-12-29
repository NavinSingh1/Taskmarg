import type { Metadata } from 'next';
import { Legal } from '@/components/site/legal';

export const metadata: Metadata = { title: 'Terms' };
export default function TermsPage() {
  return <Legal title="Terms" parts={[
    ['Your account', 'Keep your password to yourself and tell your admin if someone else may know it. You are responsible for what happens in your account.'],
    ['Your content', 'Everything you add stays yours. It is stored and shown only so the service can work.'],
    ['The demo', 'The demo company is shared by all visitors and is rebuilt every night. Do not put anything private in it.'],
    ['Payment', 'Paid plans are billed for each person, every month or every year. You can cancel at any time and keep the plan until the paid period ends.'],
    ['Ending', 'You can stop using the service whenever you like. Export your tasks first if you want a copy.'],
  ]} />;
}
