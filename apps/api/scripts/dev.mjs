/**
 * Runs the built API for "npm run dev" and restarts it after each new build, or when .env changes.
 * "node --watch" is not used: on Windows it also reacts when files are only read, and then restarts the API without end.
 * This compares modification times instead, and tsc writes .tsbuildinfo last, once per build.
 */
import { spawn } from 'node:child_process';
import { watchFile } from 'node:fs';

const ENV = '../../.env';
let child = null;
let restarting = false;

function start() {
  restarting = false;
  child = spawn(process.execPath, [`--env-file-if-exists=${ENV}`, 'dist/main.js'], { stdio: 'inherit' });
  child.on('exit', (code) => {
    child = null;
    if (restarting) start();
    else console.log(`The API stopped (code ${code}). It starts again after the next change.`);
  });
}
function restart(file) {
  if (restarting) return;
  console.log(`${file} changed, restarting the API`);
  if (!child) return start();
  restarting = true;
  child.kill();
}

for (const file of ['dist/.tsbuildinfo', ENV]) watchFile(file, { interval: 500 }, (now, before) => { if (now.mtimeMs && now.mtimeMs !== before.mtimeMs) restart(file); });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { child?.kill(); process.exit(); });
start();
