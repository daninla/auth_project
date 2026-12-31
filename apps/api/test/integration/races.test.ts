import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, PASSWORD, type TestApp } from '../support/app.js';

const NEW_PASSWORD = 'a brand new passphrase';
const LOCK_USER = 'SELECT 1 FROM users WHERE email = $1 FOR UPDATE';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(async () => t.close());

const liveSessions = (email: string) =>
  t.db.session.count({ where: { user: { email }, revokedAt: null } });
const change = (token: string) =>
  t.post('/password/change', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }, { token });
const refresh = (cookie: string) => t.post('/auth/refresh', {}, { cookie });

async function resetToken(email: string) {
  await t.post('/password/forgot', { email }).expect(202);
  return (await t.resetTokenFor(email))!;
}

/** Every access token handed out by these responses must be dead or belong to the survivor. */
async function working(tokens: (string | undefined)[]) {
  const results = await Promise.all(
    tokens.filter(Boolean).map((token) => t.get('/users/me', token)),
  );
  return results.filter((result) => result.status === 200).length;
}

describe('password change against refresh of the same session', () => {
  it('keeps the session, whichever wins', async () => {
    const account = await t.signUp();
    const [changed, refreshed] = await t.contend(
      'SELECT 1 FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = $1) FOR UPDATE',
      [account.email],
      () => [change(account.accessToken), refresh(account.cookie)],
    );
    // If the refresh wins, its successor is replaced; if it loses, it must not look like theft.
    expect(changed!.status).toBe(200);
    expect([200, 401]).toContain(refreshed!.status);
    expect(await liveSessions(account.email)).toBe(1);
    await t.get('/users/me', changed!.body.accessToken as string).expect(200);
    await refresh(t.cookieOf(changed!)).expect(200);
  });
});

describe('password reset against sign-in and refresh', () => {
  it('leaves no live session behind', async () => {
    const account = await t.signUp();
    const token = await resetToken(account.email);
    const [reset, refreshed, ...logins] = await Promise.all([
      t.post('/password/reset', { token, newPassword: NEW_PASSWORD }),
      refresh(account.cookie),
      ...Array.from({ length: 4 }, () =>
        t.post('/auth/login', { email: account.email, password: PASSWORD }),
      ),
    ]);
    expect(reset.status).toBe(204);
    expect(await liveSessions(account.email)).toBe(0);
    expect(
      await working([
        account.accessToken,
        refreshed.body.accessToken,
        ...logins.map((l) => l.body.accessToken),
      ]),
    ).toBe(0);
  });
});

describe('single-use values under forced contention', () => {
  it('accepts one challenge only once', async () => {
    const account = await t.signUp();
    const { secret } = await t.enableTwoFactor(account);
    const challengeToken = await t.challenge(account.email);
    const code = t.totp(secret);
    const submit = () => t.post('/auth/2fa/verify', { challengeToken, method: 'totp', code });
    const responses = await t.contend(LOCK_USER, [account.email], () => [
      submit(),
      submit(),
      submit(),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 401, 401]);
  });

  it('accepts one backup code only once', async () => {
    const account = await t.signUp();
    const { backupCodes } = await t.enableTwoFactor(account);
    const challenges = [await t.challenge(account.email), await t.challenge(account.email)];
    const responses = await t.contend(LOCK_USER, [account.email], () =>
      challenges.map((challengeToken) =>
        t.post('/auth/2fa/verify', { challengeToken, method: 'backup_code', code: backupCodes[0] }),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([200, 401]);
  });

  it('accepts one reset token only once', async () => {
    const email = await t.register();
    const token = await resetToken(email);
    const submit = () => t.post('/password/reset', { token, newPassword: NEW_PASSWORD });
    const responses = await t.contend(LOCK_USER, [email], () => [submit(), submit(), submit()]);
    expect(responses.map((r) => r.status).sort()).toEqual([204, 400, 400]);
  });

  it('leaves exactly one set of backup codes after two regenerations', async () => {
    const account = await t.signUp();
    const { secret } = await t.enableTwoFactor(account);
    const challengeToken = await t.challenge(account.email);
    const second = await t
      .post('/auth/2fa/verify', { challengeToken, method: 'totp', code: t.totp(secret) })
      .expect(200);
    const tokens = [account.accessToken, second.body.accessToken as string];
    for (const token of tokens) {
      await t
        .post('/auth/reauthenticate', { method: 'password', password: PASSWORD }, { token })
        .expect(200);
    }
    const responses = await t.contend(LOCK_USER, [account.email], () =>
      tokens.map((token) => t.post('/2fa/backup-codes/regenerate', {}, { token })),
    );
    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    expect(await t.db.backupCode.count({ where: { user: { email: account.email } } })).toBe(10);
  });
});

describe('parallel wrong codes', () => {
  const wrong = (challengeToken: string) =>
    t.post('/auth/2fa/verify', {
      challengeToken,
      method: 'backup_code',
      code: 'AAAA-AAAA-AAAA-AAAA',
    });
  const failures = async (email: string) =>
    (await t.db.user.findUniqueOrThrow({ where: { email } })).mfaFailedCount;

  async function protectedEmail() {
    const account = await t.signUp();
    await t.enableTwoFactor(account);
    return account.email;
  }

  it('never exceed the attempts of one challenge', async () => {
    const email = await protectedEmail();
    const challengeToken = await t.challenge(email);
    const responses = await t.contend(LOCK_USER, [email], () =>
      Array.from({ length: 8 }, () => wrong(challengeToken)),
    );
    expect(responses.every((r) => r.status === 401)).toBe(true);
    expect(responses.filter((r) => r.body.error.code === 'INVALID_CODE')).toHaveLength(5);
    expect(await failures(email)).toBe(5);
  });

  it('never exceed the budget of the user across challenges', async () => {
    const email = await protectedEmail();
    const first = await t.challenge(email);
    for (let i = 0; i < 5; i++) await wrong(first).expect(401);
    const second = await t.challenge(email);
    for (let i = 0; i < 3; i++) await wrong(second).expect(401);
    const third = await t.challenge(email);
    const responses = await t.contend(LOCK_USER, [email], () =>
      Array.from({ length: 6 }, () => wrong(third)),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([401, 401, 429, 429, 429, 429]);
    expect(await failures(email)).toBe(10);
  });
});
