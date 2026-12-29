'use client';
import { APP_NAME } from '@trestle/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useCalm } from '@/hooks/screen';
import { calm, switchTheme } from '@/lib/motion';
import { Brand } from '@/components/ui/bits';
import { Icon } from '@/components/ui/icon';
import { AttendanceSection } from './attendance';
import { DelayDemo } from './delay-demo';
import { useOpenDemo } from './demo';
import { Drift } from './drift';
import { Footer, type SiteView } from './footer';
import { HelpChat } from './help';
import { Preview } from './preview';
import { Reveal } from './reveal';
import { Tour } from './tour';
import { ChatSection, Faq, Features, Pricing, RolesSection, Views } from './sections';

/** Everything on the page that eases into place the first time it scrolls into view. */
const REVEAL = '.sec>h2,.sec>.intro,.sec>.row,.demo,.tabs,#stage,.stage,.bento>div,.split>div,.rolerow>button,.cmp,.tour,.tick,details,.cta,.fgrid>*';
const NAV = [['views', 'Views'], ['attendance', 'Attendance'], ['how', 'How it works'], ['livechat', 'Chat'], ['roles', 'Roles'], ['tour', 'Tour'], ['pricing', 'Pricing']] as const;

export function Landing() {
  const { open, enabled, session } = useOpenDemo();
  const still = useCalm();
  const [playing, setPlaying] = useState(true); // everything that moves by itself
  const [demoPlaying, setDemoPlaying] = useState(true);
  const [view, setView] = useState<SiteView>('board');
  const [help, setHelp] = useState(false);
  const showView = (v: SiteView) => { setView(v); document.getElementById('views')!.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }); };
  const pause = () => { setPlaying(!playing); setDemoPlaying(!playing); };
  return (
    <div className={`site land ${playing ? '' : 'still'}`} id="top">
      <section className="hero">
        <Drift playing={playing} />
        <header className="box top">
          <Link href="/" aria-label={`${APP_NAME}, website`}><Brand /></Link>
          <nav aria-label="Site">{NAV.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav>
          <button className="themebtn push" onClick={(e) => switchTheme(e.currentTarget)} aria-label="Switch light or dark" title="Light or dark"><Icon name="moon" /></button>
          {session ? <Link className="btn ink" href="/app/home">Open your workspace</Link> : <><Link className="btn ghost" href="/login">Log in</Link><Link className="btn ink" href="/signup">Start free</Link></>}
        </header>
        <div className="box say0">
          <h1>Keep every project moving.</h1>
          <p>{APP_NAME} keeps every project, task and deadline in one place, so your team sees a delay while there is still time to fix it.</p>
          <div className="row wrap"><Link className="btn ink big" href={session ? '/app/home' : '/signup'}>{session ? 'Open your workspace' : 'Start free'}</Link>{enabled && <button className="btn light big" onClick={() => open('ADMIN')}>Explore the app</button>}</div>
        </div>
        <div className="box heroart"><Preview playing={playing} /></div>
        {!still && <button className="motion" onClick={pause}>{playing ? 'Pause motion' : 'Play motion'}</button>}
      </section>
      <Reveal select={REVEAL}>
        <main className="route">
          <AttendanceSection playing={playing} />
          <section className="sec" id="how"><h2>Find the delay early</h2><p className="intro">One late task rarely stays alone. This sample project plays through 36 days. Drag the handle to stop on any of them.</p><DelayDemo playing={demoPlaying} onPlaying={setDemoPlaying} /></section>
          <Views view={view} onView={setView} playing={playing} />
          <Features />
          <ChatSection />
          <RolesSection />
          <Tour playing={playing} />
          <Pricing />
          <Faq />
        </main>
      </Reveal>
      <Reveal select={REVEAL}><Footer playing={playing} onView={showView} onHelp={() => setHelp(true)} /></Reveal>
      <HelpChat open={help} onOpen={setHelp} />
    </div>
  );
}
