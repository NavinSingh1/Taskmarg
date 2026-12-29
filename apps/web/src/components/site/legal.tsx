import Link from 'next/link';
import { Brand } from '@/components/ui/bits';

export const Legal = ({ title, parts }: { title: string; parts: [string, string][] }) => (
  <div className="site" style={{ minHeight: '100vh' }}>
    <header className="box top"><Link href="/" aria-label="Taskmarg, website"><Brand /></Link><Link className="btn push" href="/">Back to the website</Link></header>
    <main className="box doc"><h1>{title}</h1><p className="note">This is a draft. Have a lawyer write the final version before you launch.</p>{parts.map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}</main>
  </div>
);
