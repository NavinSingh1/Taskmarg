import Link from 'next/link';
import { Brand } from '@/components/ui/bits';

export default function NotFound() {
  return (
    <div className="site" style={{ minHeight: '100vh' }}>
      <header className="box top"><Link href="/" aria-label="Taskmarg, website"><Brand /></Link></header>
      <main className="box doc"><h1>This page does not exist</h1><p>The address may have a typing mistake, or the page was moved.</p><p style={{ marginTop: 24 }}><Link className="btn main" href="/">Go to the website</Link></p></main>
    </div>
  );
}
