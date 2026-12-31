import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestApp, PASSWORD, type TestApp } from '../support/app.js';

describe('production cookie', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp({
      NODE_ENV: 'production',
      PASSWORD_RESET_DELIVERY: 'none',
      TRUST_PROXY_HOPS: '1',
      RATE_LIMIT_MULTIPLIER: '1',
    });
  });
  afterAll(async () => t.close());

  it('is marked Secure', async () => {
    const email = await t.register();
    const response = await t.post('/auth/login', { email, password: PASSWORD }).expect(200);
    expect((response.headers['set-cookie'] as unknown as string[])[0]).toMatch(/; Secure/);
  });
});

describe('logs', () => {
  it('carry a request id and never passwords, tokens or secrets', async () => {
    let output = '';
    const capture = (chunk: unknown) => {
      output += String(chunk);
      return true;
    };
    const spies = [
      vi.spyOn(process.stdout, 'write').mockImplementation(capture),
      vi.spyOn(process.stderr, 'write').mockImplementation(capture),
    ];
    const t = await createTestApp({}, { logs: true });
    const sensitive: string[] = [PASSWORD];
    try {
      const account = await t.signUp();
      const { secret, backupCodes } = await t.enableTwoFactor(account);
      await t.post('/password/forgot', { email: account.email }).expect(202);
      const resetToken = (await t.resetTokenFor(account.email))!;
      const challengeToken = await t.challenge(account.email);
      await t
        .post('/auth/2fa/verify', { challengeToken, method: 'backup_code', code: backupCodes[0] })
        .expect(200);
      await t.post('/auth/refresh', {}, { cookie: account.cookie }).expect(200);
      await t.post('/auth/refresh', {}, { cookie: account.cookie }).expect(401);
      await t
        .post('/password/reset', { token: resetToken, newPassword: 'a brand new passphrase' })
        .expect(204);
      sensitive.push(
        'a brand new passphrase',
        account.accessToken,
        account.cookie.split('=')[1]!,
        secret,
        backupCodes[0]!,
        backupCodes[0]!.replaceAll('-', ''),
        resetToken,
        challengeToken,
      );
    } finally {
      await t.close();
      spies.forEach((spy) => spy.mockRestore());
    }
    expect(output).toContain('refresh_reuse_detected');
    expect(output).toMatch(/"requestId":"[0-9a-f-]{36}"/);
    for (const value of sensitive) expect(output).not.toContain(value);
  });
});
