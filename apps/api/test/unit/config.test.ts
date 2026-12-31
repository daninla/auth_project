import { describe, expect, it } from 'vitest';
import { AppConfig } from '../../src/platform/config/config.js';

const base = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://u:p@localhost/db',
  WEB_ORIGIN: 'https://app.example',
  JWT_SECRET: 'x'.repeat(32),
  TOTP_ENCRYPTION_KEYS: JSON.stringify({ k: Buffer.alloc(32).toString('base64') }),
  TOTP_ACTIVE_KEY_ID: 'k',
  TRUST_PROXY_HOPS: '1',
};

describe('configuration', () => {
  it('accepts a valid production setup with secure cookies', () => {
    expect(AppConfig.load(base).secureCookies).toBe(true);
  });

  it.each([
    ['development reset delivery', { PASSWORD_RESET_DELIVERY: 'file' }],
    ['implicit proxy trust', { TRUST_PROXY_HOPS: undefined }],
    ['relaxed rate limits', { RATE_LIMIT_MULTIPLIER: '10' }],
    ['missing environment name', { NODE_ENV: undefined }],
    ['short signing secret', { JWT_SECRET: 'short' }],
    ['unknown active key', { TOTP_ACTIVE_KEY_ID: 'other' }],
    ['weak password hashing', { ARGON2_MEMORY_KIB: '1024' }],
    ['origin without a scheme', { WEB_ORIGIN: 'app.example:443' }],
    ['empty origin list', { WEB_ORIGIN: ',' }],
    ['plain http origin', { WEB_ORIGIN: 'http://app.example' }],
    ['excessive token lifetime', { ACCESS_TOKEN_TTL_SECONDS: '86400' }],
  ])('rejects %s', (_, override) => {
    expect(() => AppConfig.load({ ...base, ...override })).toThrow('Invalid configuration');
  });

  it('never echoes secret values in errors', () => {
    expect(() => AppConfig.load({ ...base, TOTP_ENCRYPTION_KEYS: 'super-secret' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('super-secret') }),
    );
  });
});
