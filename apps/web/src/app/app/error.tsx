'use client';
import { useEffect } from 'react';

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <div className="panel empty" role="alert"><b>This page stopped working</b><span>Your saved work is safe. Try the page again.</span><button className="btn main" onClick={reset}>Try again</button></div>;
}
