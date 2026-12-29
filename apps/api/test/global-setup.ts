import { execFileSync } from 'node:child_process';
import { TEST_DB } from './env.js';

export default () => {
  execFileSync('node', ['scripts/migrate.mjs', '--reset'], { env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: TEST_DB }, stdio: 'pipe' });
};
