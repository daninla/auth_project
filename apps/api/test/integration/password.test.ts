import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, PASSWORD, type TestApp } from '../support/app.js';

const NEW_PASSWORD = 'a brand new passphrase';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(async () => t.close());

const change = (token: string, currentPassword = PASSWORD, newPassword = NEW_PASSWORD) =>
  t.post('/password/change', { currentPassword, newPassword }, { token });
const forgot = (email: string) => t.post('/password/forgot', { email });
const reset = (token: string, newPassword = NEW_PASSWORD) =>
  t.post('/password/reset', { token, newPassword });

describe('change password', () => {
  it('requires the current password and a different new one', async () => {
    const account = await t.signUp();
    const wrong = await change(account.accessToken, 'not the current password').expect(403);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
    const same = await change(account.accessToken, PASSWORD, PASSWORD).expect(400);
    expect(same.body.error.code).toBe('PASSWORD_UNCHANGED');
  });

  it('keeps only the current session and replaces its tokens', async () => {
    const account = await t.signUp();
    const other = await t.login(account.email);
    const response = await change(account.accessToken).expect(200);

    await t.get('/users/me', response.body.accessToken as string).expect(200);
    await t.get('/users/me', account.accessToken).expect(401);
    await t.get('/users/me', other.accessToken).expect(401);
    await t.post('/auth/refresh', {}, { cookie: other.cookie }).expect(401);

    // The superseded cookie fails without being treated as theft.
    const stale = await t.post('/auth/refresh', {}, { cookie: account.cookie }).expect(401);
    expect(stale.headers['set-cookie']).toBeUndefined();
    await t.post('/auth/refresh', {}, { cookie: t.cookieOf(response) }).expect(200);
    await t.login(account.email, NEW_PASSWORD);
  });
});

describe('password recovery', () => {
  it('answers identically for known and unknown emails', async () => {
    const email = await t.register();
    const known = await forgot(email).expect(202);
    const unknownEmail = t.newEmail();
    const unknown = await forgot(unknownEmail).expect(202);
    expect(known.body).toEqual(unknown.body);
    expect(await t.resetTokenFor(unknownEmail)).toBeUndefined();
  });

  it('resets once, revokes every session and does not sign in', async () => {
    const account = await t.signUp();
    await forgot(account.email).expect(202);
    const token = (await t.resetTokenFor(account.email))!;
    const stored = await t.db.passwordResetToken.findFirstOrThrow({
      where: { user: { email: account.email } },
    });
    expect(Buffer.from(stored.tokenHash).toString('base64url')).not.toBe(token);

    const response = await reset(token).expect(204);
    expect(response.headers['set-cookie']?.[0]).toMatch(/^refresh_token=;/);
    await t.get('/users/me', account.accessToken).expect(401);
    await t.post('/auth/refresh', {}, { cookie: account.cookie }).expect(401);
    const reuse = await reset(token, 'yet another passphrase').expect(400);
    expect(reuse.body.error.code).toBe('RESET_TOKEN_INVALID');
    await t.post('/auth/login', { email: account.email, password: PASSWORD }).expect(401);
    await t.login(account.email, NEW_PASSWORD);
  });

  it('expires tokens and supersedes older ones', async () => {
    const email = await t.register();
    await forgot(email).expect(202);
    const first = (await t.resetTokenFor(email))!;
    t.clock.advance(1);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await forgot(email).expect(202);
    const second = (await t.resetTokenFor(email))!;
    expect(second).not.toBe(first);
    await reset(first).expect(400);
    t.clock.advance(1800);
    await reset(second).expect(400);
  });

  it('lets exactly one of several parallel resets succeed', async () => {
    const email = await t.register();
    await forgot(email).expect(202);
    const token = (await t.resetTokenFor(email))!;
    const responses = await Promise.all(Array.from({ length: 5 }, () => reset(token)));
    expect(responses.map((r) => r.status).sort()).toEqual([204, 400, 400, 400, 400]);
  });

  it('invalidates a pending reset link when the password changes', async () => {
    const account = await t.signUp();
    await forgot(account.email).expect(202);
    const token = (await t.resetTokenFor(account.email))!;
    await change(account.accessToken).expect(200);
    await reset(token, 'yet another passphrase').expect(400);
  });
});

describe('races against a password change', () => {
  it('leaves no session created with the old password', async () => {
    const account = await t.signUp();
    const [changed, ...logins] = await Promise.all([
      change(account.accessToken),
      ...Array.from({ length: 6 }, () =>
        t.post('/auth/login', { email: account.email, password: PASSWORD }),
      ),
    ]);
    expect(changed.status).toBe(200);
    for (const login of logins) {
      if (login.status !== 200) continue;
      await t.get('/users/me', login.body.accessToken as string).expect(401);
    }
    const live = await t.db.session.count({
      where: { user: { email: account.email }, revokedAt: null },
    });
    expect(live).toBe(1);
  });
});
