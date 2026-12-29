import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

// One .env at the top of the repository serves the API and the website.
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));

const api = process.env.API_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  outputFileTracingRoot: root,
  turbopack: { root },
  poweredByHeader: false,
  // Next.js cuts passed-on requests at 10 MB by default. A little above the API's own limit, so the API gives the answer.
  experimental: { proxyClientMaxBodySize: `${Number(process.env.MAX_UPLOAD_MB ?? 25) + 5}mb` as `${number}mb` },
  env: { NEXT_PUBLIC_LIVE_URL: process.env.NEXT_PUBLIC_LIVE_URL ?? api },
  // The browser talks to one address, so the login cookie belongs to this site.
  rewrites: async () => [{ source: '/api/:path*', destination: `${api}/api/:path*` }],
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
      ],
    },
  ],
};
export default config;
