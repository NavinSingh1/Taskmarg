import { APP_NAME } from '@trestle/shared';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import './globals.css';
import { Providers } from './providers';

const overpass = localFont({
  src: './overpass.woff2', weight: '100 900', variable: '--font-overpass', display: 'swap', adjustFontFallback: false,
  declarations: [{ prop: 'ascent-override', value: '96%' }, { prop: 'descent-override', value: '28%' }, { prop: 'line-gap-override', value: '0%' }],
});

export const metadata: Metadata = {
  title: { default: `${APP_NAME}: keep every project moving`, template: `%s | ${APP_NAME}` },
  description: 'Projects, tasks, deadlines and team chat in one place, so your team sees a delay while there is still time to fix it.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#FFCB1F' }, { media: '(prefers-color-scheme: dark)', color: '#10133A' }] };

/** Runs before the page is painted, so a person who chose dark never sees a white flash. */
const THEME = `try{if(localStorage.getItem('taskmarg.theme')==='dark')document.documentElement.dataset.theme='dark'}catch{}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="light" data-scroll-behavior="smooth" className={overpass.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME }} /></head>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
