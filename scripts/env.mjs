/** Makes .env from .env.example with a fresh random secret. An existing .env is left alone. */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

if (existsSync('.env')) console.log('.env is already there.');
else {
  writeFileSync('.env', readFileSync('.env.example', 'utf8').replace(/^AUTH_SECRET=.*$/m, `AUTH_SECRET=${randomBytes(32).toString('base64url')}`), { mode: 0o600 });
  console.log('Created .env with a new secret. Check DATABASE_URL in it if your PostgreSQL is not the one from docker-compose.yml.');
}
