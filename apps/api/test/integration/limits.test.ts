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

  it('limits recovery requests per email', async () => {
    const email = t.newEmail();
    for (let i = 0; i < 3; i++) await t.post('/password/forgot', { email }).expect(202);
    await t.post('/password/forgot', { email: email.toUpperCase() }).expect(429);
  });
});
