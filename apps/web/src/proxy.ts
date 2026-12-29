import { type NextRequest, NextResponse } from 'next/server';

/** Sends visitors without a login cookie to the login page before the app loads. The API checks the login itself on every request. */
export function proxy(req: NextRequest) {
  if (req.cookies.has('taskmarg.session_token') || req.cookies.has('__Secure-taskmarg.session_token')) return NextResponse.next();
  const url = new URL('/login', req.url);
  url.searchParams.set('next', req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(url);
}
export const config = { matcher: ['/app/:path*', '/welcome'] };
