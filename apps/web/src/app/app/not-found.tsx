import Link from 'next/link';

export default function NotFound() { return <div className="panel empty"><b>This page does not exist</b><Link className="btn main" href="/app/home">Go to Home</Link></div>; }
