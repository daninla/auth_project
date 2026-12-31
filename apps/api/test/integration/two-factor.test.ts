import { generateSync } from 'otplib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, PASSWORD, type Account, type TestApp } from '../support/app.js';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(async () => t.close());

const WRONG = '000000';
const verify = (challengeToken: string, code: string, method = 'totp') =>
  t.post('/auth/2fa/verify', { challengeToken, method, code });
const reauth = (account: Account, body: object) =>
  t.post('/auth/reauthenticate', body, { token: account.accessToken });
const withPassword = { method: 'password', password: PASSWORD };
const currentCode = (secret: string) =>
  generateSync({ secret, epoch: Math.floor(t.clock.now().getTime() / 1000) });

async function protectedAccount() {
  const account = await t.signUp();
  return { account, ...(await t.enableTwoFactor(account)) };
}

describe('setup', () => {
  it('needs password re-authentication and stays off until confirmed', async () => {
    const account = await t.signUp();
    const denied = await t.post('/2fa/setup', {}, { token: account.accessToken }).expect(403);
    expect(denied.body.error.code).toBe('REAUTH_REQUIRED');

    await reauth(account, withPassword).expect(200);
    const setup = await t.post('/2fa/setup', {}, { token: account.accessToken }).expect(200);
    expect(setup.body.otpauthUri).toContain('otpauth://totp/');
    // Single use: a second setup needs a new confirmation of identity.
    await t.post('/2fa/setup', {}, { token: account.accessToken }).expect(403);
    const me = await t.get('/users/me', account.accessToken).expect(200);
    expect(me.body.twoFactorEnabled).toBe(false);
    await t.login(account.email);

    const bad = await t
      .post('/2fa/confirm', { code: WRONG }, { token: account.accessToken })
      .expect(403);
    expect(bad.body.error.code).toBe('INVALID_CODE');
  });

  it('stores only encrypted secrets and hashed codes', async () => {
    const { account, secret, backupCodes } = await protectedAccount();
    expect(backupCodes).toHaveLength(10);
    const user = await t.db.user.findUniqueOrThrow({
      where: { email: account.email },
      include: { twoFactor: true, backupCodes: true },
    });
    const dump = JSON.stringify(user, (_, v) => (typeof v === 'bigint' ? String(v) : v));
    expect(user.twoFactor?.encryptedSecret).toMatch(/^v1:t1:/);
    expect(dump).not.toContain(secret);
    expect(dump).not.toContain(backupCodes[0]!.replaceAll('-', ''));
  });

  it('expires a pending setup and binds it to its session', async () => {
    const account = await t.signUp();
    const other = await t.login(account.email);
    await reauth(account, withPassword).expect(200);
    const setup = await t.post('/2fa/setup', {}, { token: account.accessToken }).expect(200);
    const secret = setup.body.secret as string;
    const foreign = await t
      .post('/2fa/confirm', { code: t.totp(secret) }, { token: other.accessToken })
      .expect(409);
    expect(foreign.body.error.code).toBe('SETUP_NOT_PENDING');
    t.clock.advance(601);
    const late = await t.login(account.email);
    await t.post('/2fa/confirm', { code: t.totp(secret) }, { token: late.accessToken }).expect(409);
  });
});

describe('two-factor login', () => {
  it('gives only a limited challenge until the second factor is verified', async () => {
    const { account, secret } = await protectedAccount();
    const sessions = await t.db.session.count();
    const response = await t
      .post('/auth/login', { email: account.email, password: PASSWORD })
      .expect(200);
    expect(response.body.status).toBe('2fa_required');
    expect(response.body.accessToken).toBeUndefined();
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(await t.db.session.count()).toBe(sessions);
    const challenge = response.body.challengeToken as string;
    await t.get('/users/me', challenge).expect(401);

    const verified = await verify(challenge, t.totp(secret)).expect(200);
    await t.get('/users/me', verified.body.accessToken as string).expect(200);
    const again = await verify(challenge, t.totp(secret)).expect(401);
    expect(again.body.error.code).toBe('CHALLENGE_INVALID');
  });

  it('rejects a replayed time step on another challenge', async () => {
    const { account, secret } = await protectedAccount();
    const code = t.totp(secret);
    await verify(await t.challenge(account.email), code).expect(200);
    const replay = await verify(await t.challenge(account.email), code).expect(401);
    expect(replay.body.error.code).toBe('INVALID_CODE');
  });

  it('lets one of two parallel submissions of the same step win', async () => {
    const { account, secret } = await protectedAccount();
    const challenges = [await t.challenge(account.email), await t.challenge(account.email)];
    const code = t.totp(secret);
    const responses = await Promise.all(challenges.map((challenge) => verify(challenge, code)));
    expect(responses.map((r) => r.status).sort()).toEqual([200, 401]);
  });

  it('expires challenges', async () => {
    const { account, secret } = await protectedAccount();
    const challenge = await t.challenge(account.email);
    t.clock.advance(301);
    await verify(challenge, t.totp(secret)).expect(401);
  });

  it('locks a challenge after five wrong codes', async () => {
    const { account, secret } = await protectedAccount();
    const challenge = await t.challenge(account.email);
    for (let i = 0; i < 5; i++) await verify(challenge, WRONG).expect(401);
    const locked = await verify(challenge, t.totp(secret)).expect(401);
    expect(locked.body.error.code).toBe('CHALLENGE_INVALID');
  });

  it('enforces a per-user failure budget that new challenges do not reset', async () => {
    const { account, secret } = await protectedAccount();
    const challenges = [
      await t.challenge(account.email),
      await t.challenge(account.email),
      await t.challenge(account.email),
    ];
    const responses = await Promise.all(
      Array.from({ length: 15 }, (_, i) => verify(challenges[i % 3]!, WRONG)),
    );
    expect(responses.filter((r) => r.body.error.code === 'INVALID_CODE')).toHaveLength(10);
    const blocked = await verify(await t.challenge(account.email), t.totp(secret)).expect(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    t.clock.advance(901);
    await verify(await t.challenge(account.email), t.totp(secret)).expect(200);
  });

  it('dies with a password change', async () => {
    const { account, secret } = await protectedAccount();
    const session = await verify(await t.challenge(account.email), t.totp(secret)).expect(200);
    const challenge = await t.challenge(account.email);
    await t
      .post(
        '/password/change',
        { currentPassword: PASSWORD, newPassword: 'a brand new passphrase' },
        { token: session.body.accessToken as string },
      )
      .expect(200);
    await verify(challenge, t.totp(secret)).expect(401);
  });

  it('accepts each backup code once, even concurrently', async () => {
    const { account, backupCodes } = await protectedAccount();
    const challenges = [await t.challenge(account.email), await t.challenge(account.email)];
    const code = backupCodes[0]!.toLowerCase();
    const responses = await Promise.all(challenges.map((c) => verify(c, code, 'backup_code')));
    expect(responses.map((r) => r.status).sort()).toEqual([200, 401]);
    await verify(await t.challenge(account.email), code, 'backup_code').expect(401);
    const session = responses.find((r) => r.status === 200)!.body.accessToken as string;
    const me = await t.get('/users/me', session).expect(200);
    expect(me.body.backupCodesRemaining).toBe(9);
  });
});

describe('sensitive changes', () => {
  it('requires fresh, single-use re-authentication of an accepted kind', async () => {
    const { account } = await protectedAccount();
    const disable = () => t.post('/2fa/disable', {}, { token: account.accessToken });
    await disable().expect(403);
    await reauth(account, withPassword).expect(200);
    t.clock.advance(301);
    await disable().expect(403);
    await t.post('/2fa/backup-codes/regenerate', {}, { token: account.accessToken }).expect(403);
  });

  it('keeps re-authentication bound to the session that performed it', async () => {
    const { account, secret } = await protectedAccount();
    const response = await verify(await t.challenge(account.email), t.totp(secret)).expect(200);
    const other = { ...account, accessToken: response.body.accessToken as string };
    const regenerate = (token: string) => t.post('/2fa/backup-codes/regenerate', {}, { token });

    await reauth(account, withPassword).expect(200);
    await regenerate(other.accessToken).expect(403);
    await reauth(other, withPassword).expect(200);
    await regenerate(account.accessToken).expect(200);
    // Using one session's confirmation leaves the other session's intact.
    await regenerate(other.accessToken).expect(200);
  });

  it('regenerates codes, invalidating the old set', async () => {
    const { account, secret, backupCodes } = await protectedAccount();
    await reauth(account, { method: 'totp', code: t.totp(secret) }).expect(200);
    const response = await t
      .post('/2fa/backup-codes/regenerate', {}, { token: account.accessToken })
      .expect(200);
    expect(response.body.backupCodes).toHaveLength(10);
    await verify(await t.challenge(account.email), backupCodes[0]!, 'backup_code').expect(401);
    await verify(
      await t.challenge(account.email),
      response.body.backupCodes[0] as string,
      'backup_code',
    ).expect(200);
  });

  it('does not reuse a TOTP step for re-authentication', async () => {
    const { account, secret } = await protectedAccount();
    const response = await reauth(account, { method: 'totp', code: currentCode(secret) }).expect(
      403,
    );
    expect(response.body.error.code).toBe('INVALID_CODE');
  });

  it('disabling removes the secret and every backup code', async () => {
    const { account } = await protectedAccount();
    await reauth(account, withPassword).expect(200);
    await t.post('/2fa/disable', {}, { token: account.accessToken }).expect(204);
    const user = await t.db.user.findUniqueOrThrow({
      where: { email: account.email },
      include: { twoFactor: true, backupCodes: true },
    });
    expect(user.twoFactor).toBeNull();
    expect(user.backupCodes).toHaveLength(0);
    await t.login(account.email);
  });

  it('keeps 2FA enabled after a password reset', async () => {
    const { account } = await protectedAccount();
    await t.post('/password/forgot', { email: account.email }).expect(202);
    const token = (await t.resetTokenFor(account.email))!;
    await t.post('/password/reset', { token, newPassword: 'a brand new passphrase' }).expect(204);
    const response = await t
      .post('/auth/login', { email: account.email, password: 'a brand new passphrase' })
      .expect(200);
    expect(response.body.status).toBe('2fa_required');
  });
});
