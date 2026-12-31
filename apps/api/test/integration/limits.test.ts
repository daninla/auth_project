import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, PASSWORD, type TestApp } from '../support/app.js';

let t: TestApp;
beforeAll(async () => (t = await createTestApp({ RATE_LIMIT_MULTIPLIER: '1' })));
afterAll(async () => t.close());

describe('rate limits', () => {
  it('limits login per address and email, identically for unknown emails', async () => {
    const email = t.newEmail();
    const attempt = () => t.post('/auth/login', { email, password: PASSWORD });
    for (let i = 0; i < 5; i++) await attempt().expect(401);
    const limited = await attempt().expect(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    t.clock.advance(61);
    await attempt().expect(401);
  });

  it('limits sign-in attempts per address across many accounts', async () => {
    t.clock.advance(3600);
    const attempt = () => t.post('/auth/login', { email: t.newEmail(), password: PASSWORD });
    for (let i = 0; i < 30; i++) await attempt().expect(401);
    await attempt().expect(429);
  });

  it('limits recovery requests per email', async () => {
    const email = t.newEmail();
    for (let i = 0; i < 3; i++) await t.post('/password/forgot', { email }).expect(202);
    await t.post('/password/forgot', { email: email.toUpperCase() }).expect(429);
  });

  it.each([
    ['/auth/register', 5, {}],
    ['/auth/refresh', 30, {}],
    ['/auth/logout', 30, {}],
    ['/auth/2fa/verify', 30, {}],
    ['/password/reset', 10, {}],
  ])('limits %s per address', async (path, limit, body) => {
    t.clock.advance(3600);
    for (let i = 0; i < limit; i++) expect((await t.post(path, body)).status).not.toBe(429);
    await t.post(path, body).expect(429);
  });

  it.each([
    ['/auth/reauthenticate', 5],
    ['/password/change', 5],
    ['/2fa/setup', 5],
    ['/2fa/confirm', 5],
    ['/2fa/disable', 5],
    ['/2fa/backup-codes/regenerate', 5],
    ['/auth/logout-others', 10],
  ])('limits %s per user', async (path, limit) => {
    t.clock.advance(3600);
    const account = await t.signUp();
    const call = () => t.post(path, {}, { token: account.accessToken });
    for (let i = 0; i < limit; i++) expect((await call()).status).not.toBe(429);
    await call().expect(429);
  });
});
