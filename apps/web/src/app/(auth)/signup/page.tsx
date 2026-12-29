import type { Metadata } from 'next';
import { SignUp } from '@/components/site/signup';

export const metadata: Metadata = { title: 'Create your account' };
export default function SignUpPage() { return <SignUp />; }
