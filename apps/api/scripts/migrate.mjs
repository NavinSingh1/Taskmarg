/**
 * Applies the SQL files in prisma/migrations in order, once each, inside a transaction.
 * Usage: node scripts/migrate.mjs [--reset]   (--reset drops everything first and is refused in production)
 */
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../prisma/migrations');
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env first.');
  process.exit(1);
}

const db = new pg.Client({ connectionString: url });
await db.connect();
try {
  if (process.argv.includes('--reset')) {
    if (process.env.NODE_ENV === 'production') throw new Error('Refusing to reset a production database.');
    await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    console.log('Database emptied.');
  }
  await db.query('SELECT pg_advisory_lock(72707369)'); // one migrator at a time
  await db.query('CREATE TABLE IF NOT EXISTS "_migration" ("name" TEXT PRIMARY KEY, "checksum" TEXT NOT NULL, "appliedAt" TIMESTAMPTZ NOT NULL DEFAULT now())');
  const applied = new Map((await db.query('SELECT "name", "checksum" FROM "_migration"')).rows.map((r) => [r.name, r.checksum]));

  for (const entry of (await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
    const sql = await readFile(join(dir, entry, 'migration.sql'), 'utf8');
    const checksum = createHash('sha256').update(sql.replaceAll('\r\n', '\n')).digest('hex');
    if (applied.has(entry)) {
      if (applied.get(entry) !== checksum) throw new Error(`Migration ${entry} was edited after it was applied. Add a new migration instead.`);
      continue;
    }
    await db.query('BEGIN');
    await db.query(sql);
    await db.query('INSERT INTO "_migration" ("name", "checksum") VALUES ($1, $2)', [entry, checksum]);
    await db.query('COMMIT');
    console.log(`Applied ${entry}`);
  }
  console.log('Database is up to date.');
} catch (error) {
  await db.query('ROLLBACK').catch(() => {});
  console.error(`Migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await db.end();
}
