'use client';
import { APP_NAME, ROLES, ROLE_LABEL } from '@trestle/shared';
import Link from 'next/link';
import { authApi } from '@/lib/api';
import { Brand } from '@/components/ui/bits';
import { useOpenDemo } from './demo';
import { Drift } from './drift';

const PRODUCT = [['how', 'How it works'], ['features', 'Features'], ['attendance', 'Attendance'], ['livechat', 'Team chat'], ['roles', 'Roles'], ['pricing', 'Pricing']] as const;
export const SITE_VIEWS = ['board', 'list', 'calendar', 'timeline'] as const;
export type SiteView = (typeof SITE_VIEWS)[number];

export function Footer({ playing, onView, onHelp }: { playing: boolean; onView: (v: SiteView) => void; onHelp: () => void }) {
  const { open, enabled, session } = useOpenDemo();
  return (
    <footer className="foot">
      <div className="box">
        <div className="cta">
          <Drift tone="blue" playing={playing} />
          <div>
            <h2>Start your next project today.</h2><p>Free for up to five people. No card needed.</p>
            <div className="row wrap">{session ? <Link className="btn big sunny" href="/app/home">Open your workspace</Link> : <><Link className="btn big sunny" href="/signup">Create free account</Link><button className="btn big line2" onClick={onHelp}>Chat with us</button></>}</div>
          </div>
        </div>
      </div>
      <div className="box fgrid">
        <div className="fbrand"><Brand /><p>Projects, tasks and team chat in one place, so nothing slips without someone noticing.</p></div>
        <nav aria-label="Product"><h3>Product</h3><ul>{PRODUCT.map(([id, label]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}</ul></nav>
        <nav aria-label="Project views"><h3>Views</h3><ul>{SITE_VIEWS.map((v) => <li key={v}><button onClick={() => onView(v)}>{v[0]!.toUpperCase() + v.slice(1)}</button></li>)}</ul></nav>
        {enabled ? <nav aria-label="Try the demo"><h3>Try the demo as</h3><ul>{[...ROLES].reverse().map((r) => <li key={r}><button onClick={() => open(r)}>{ROLE_LABEL[r]}</button></li>)}</ul></nav> : <span />}
        <nav aria-label="Help"><h3>Help</h3><ul><li><button onClick={onHelp}>Chat with us</button></li><li><a href="#faq">Questions</a></li>{session ? <><li><Link href="/app/settings/profile">Your account</Link></li><li><button onClick={() => void authApi.logOut().then(() => location.assign('/'))}>Log out</button></li></> : <><li><Link href="/signup">Create account</Link></li><li><Link href="/login">Log in</Link></li></>}</ul></nav>
      </div>
      <div className="box fend"><span>© {new Date().getFullYear()} {APP_NAME}</span><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><a href="#top" className="push">Back to top</a></div>
      <div className="strip" aria-hidden="true">{['#2733E6', '#00B3CC', '#00835B', '#FFCB1F', '#FF8A1F', '#FF5FA2', '#7A35E8'].map((c) => <i key={c} style={{ background: c }} />)}</div>
    </footer>
  );
}
