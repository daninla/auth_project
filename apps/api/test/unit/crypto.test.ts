import { generateSync } from 'otplib';
import { describe, expect, it } from 'vitest';
import {
  base32Decode,
  base32Encode,
  generateBackupCode,
  generateOpaqueToken,
} from '../../src/common/security/opaque-token.js';
import { AesGcmSecretCipher } from '../../src/platform/crypto/secret-cipher.js';
import { generateTotpSecret, matchTotpStep, totpCode } from '../../src/common/security/totp.js';

describe('TOTP', () => {
  it('matches the RFC 6238 SHA-1 vectors (last six digits)', () => {
    const secret = base32Encode(Buffer.from('12345678901234567890'));
    for (const [seconds, code] of [
      [59, '287082'],
      [1111111109, '081804'],
      [2000000000, '279037'],
    ] as const) {
      expect(totpCode(secret, Math.floor(seconds / 30))).toBe(code);
    }
  });

  it('agrees with an independent implementation and allows one step of drift', () => {
    const secret = generateTotpSecret();
    const now = new Date(1_900_000_015_000);
    const step = Math.floor(now.getTime() / 30_000);
    const at = (offset: number) =>
      generateSync({ secret, epoch: now.getTime() / 1000 + offset * 30 });
    expect(matchTotpStep(secret, at(0), now)).toBe(step);
    expect(matchTotpStep(secret, at(-1), now)).toBe(step - 1);
    expect(matchTotpStep(secret, at(1), now)).toBe(step + 1);
    expect(matchTotpStep(secret, at(3), now)).toBeNull();
  });
});

describe('secret encryption', () => {
  const keys = new Map([
    ['a', Buffer.alloc(32, 1)],
    ['b', Buffer.alloc(32, 2)],
  ]);
  const cipher = new AesGcmSecretCipher(keys, 'a');

  it('round-trips with a fresh IV and reads old keys after rotation', () => {
    const first = cipher.encrypt('secret', 'user-1');
    expect(cipher.encrypt('secret', 'user-1')).not.toBe(first);
    expect(new AesGcmSecretCipher(keys, 'b').decrypt(first, 'user-1')).toBe('secret');
  });

  it('rejects another owner, tampering and unknown keys', () => {
    const envelope = cipher.encrypt('secret', 'user-1');
    const parts = envelope.split(':');
    const flipped = Buffer.from(parts[4]!, 'base64url');
    flipped[0]! ^= 1;
    expect(() => cipher.decrypt(envelope, 'user-2')).toThrow();
    expect(() =>
      cipher.decrypt([...parts.slice(0, 4), flipped.toString('base64url')].join(':'), 'user-1'),
    ).toThrow();
    expect(() => cipher.decrypt(envelope.replace('v1:a:', 'v1:zz:'), 'user-1')).toThrow(
      'Unknown encryption key id',
    );
  });
});

describe('random values', () => {
  it('produces high-entropy tokens and backup codes', () => {
    expect(generateOpaqueToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateBackupCode()).toMatch(/^[A-Z2-7]{16}$/);
    const bytes = Buffer.from('hello world!');
    expect(base32Decode(base32Encode(bytes)).subarray(0, bytes.length)).toEqual(bytes);
  });
});
