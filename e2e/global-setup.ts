import { execFileSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import pg from 'pg';
import { DATABASE_URL, OUTBOX_DIR } from './env';

export default async function setup(): Promise<void> {
  const url = new URL(DATABASE_URL);
  url.pathname = '/postgres';
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = 'auth_e2e'");
  if (exists.rowCount === 0) await client.query('CREATE DATABASE auth_e2e');
  await client.end();
  execFileSync('pnpm', ['--filter', '@auth/api', 'exec', 'prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL },
    stdio: 'pipe',
  });
  await rm(OUTBOX_DIR, { recursive: true, force: true });
}
