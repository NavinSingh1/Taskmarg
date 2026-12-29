import type { Metadata } from 'next';
import { ResetPassword } from '@/components/site/password';

export const metadata: Metadata = { title: 'Choose a new password', referrer: 'no-referrer' };
export default function ResetPasswordPage() { return <ResetPassword />; }
