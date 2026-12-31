import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, PASSWORD, type TestApp } from '../support/app.js';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(async () => t.close());

const reasons = async (email: string) =>
  (await t.db.session.findMany({ where: { user: { email } } }))
    .map((session) => session.revokeReason)
    .sort();

describe('session history', () => {
  it('keeps expired sessions expired when the others are revoked', async () => {
    const email = await t.register();
    await t.login(email);
    t.clock.advance(8 * 86_400);
    const current = await t.login(email);
    await t.login(email);

    const response = await t.post('/auth/logout-others', {}, { token: current.accessToken });
    expect(response.body.revokedCount).toBe(1);
    // The expired one keeps no revoke reason.
    expect(await reasons(email)).toEqual(['LOGOUT_OTHERS', null, null]);
  });
});

describe('re-authentication', () => {
  it('rejects a method the action does not accept', async () => {
    const account = await t.signUp();
    const { secret } = await t.enableTwoFactor(account);
    const token = account.accessToken;
    const challengeToken = await t.challenge(account.email);
    const other = await t
      .post('/auth/2fa/verify', { challengeToken, method: 'totp', code: t.totp(secret) })
      .expect(200);
    await t
      .post('/auth/reauthenticate', { method: 'totp', code: t.totp(secret) }, { token })
      .expect(200);
    const otherToken = other.body.accessToken as string;
    await t
      .post(
        '/auth/reauthenticate',
        { method: 'password', password: PASSWORD },
        { token: otherToken },
      )
      .expect(200);
    await t.post('/2fa/disable', {}, { token: otherToken }).expect(204);

    // Setup accepts only a password, and this session confirmed with a code.
    await t.post('/2fa/setup', {}, { token }).expect(403);
  });
});

describe('password blocklist', () => {
  it.each(['123123123123', 'password1111', 'qwertyuiopas', 'abcdefghijkl', 'aaaaaaaaaaaaaaa'])(
    'rejects %s',
    async (password) => {
      await t.post('/auth/register', { email: t.newEmail(), password }).expect(400);
    },
  );
});
