import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const API_PORT = 3101;
export const WEB_PORT = 5174;
export const DATABASE_URL = 'postgresql://auth:auth_local_only@127.0.0.1:5433/auth_e2e';
export const OUTBOX_DIR = join(tmpdir(), 'auth-e2e-outbox');

/** Throwaway values for a local test run. */
export const apiEnv = {
  NODE_ENV: 'test',
  PORT: String(API_PORT),
  DATABASE_URL,
  WEB_ORIGIN: `http://localhost:${WEB_PORT}`,
  JWT_SECRET: randomBytes(48).toString('base64url'),
  TOTP_ENCRYPTION_KEYS: JSON.stringify({ e2e: randomBytes(32).toString('base64') }),
  TOTP_ACTIVE_KEY_ID: 'e2e',
  PASSWORD_RESET_DELIVERY: 'file',
  DEV_OUTBOX_DIR: OUTBOX_DIR,
  RATE_LIMIT_MULTIPLIER: '100',
};
