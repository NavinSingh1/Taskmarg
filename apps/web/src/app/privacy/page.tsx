import type { Metadata } from 'next';
import { Legal } from '@/components/site/legal';

export const metadata: Metadata = { title: 'Privacy' };
export default function PrivacyPage() {
  return <Legal title="Privacy" parts={[
    ['What is stored', 'Your name, email, workspaces, projects, tasks, comments, files and chat messages are stored on the server so your team can work with them. A login also stores the browser name and internet address it came from.'],
    ['Passwords', 'Your password is turned into a one-way code before it is saved, so nobody can read the original.'],
    ['Cookies', 'One cookie keeps you logged in. There are no advertising or tracking cookies.'],
    ['Who can see your work', 'Only people in your workspace, and only the projects their role allows. Founders and admins cannot read direct messages between other people.'],
    ['Deleting your data', 'A founder or admin can delete the workspace in Settings, which removes everything in it. Deleted tasks are kept for 30 days so they can be restored, then removed for good.'],
  ]} />;
}
