'use client';
import { useEffect } from 'react';

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main className="box doc" role="alert"><h1>This page stopped working</h1><p>Try it again. If it keeps happening, come back in a few minutes.</p><p style={{ marginTop: 24 }}><button className="btn main" onClick={reset}>Try again</button></p></main>;
}
