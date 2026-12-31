import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, ORIGIN, PASSWORD, type TestApp } from '../support/app.js';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(async () => t.close());

describe('registration', () => {
  it('creates an account without a session and stores an Argon2id hash', async () => {
    const email = t.newEmail();
    const response = await t.post('/auth/register', { email, password: PASSWORD }).expect(201);
    expect(response.body.user).toMatchObject({ email });
    expect(response.headers['set-cookie']).toBeUndefined();
    const user = await t.db.user.findUniqueOrThrow({
      where: { email },
      include: { sessions: true },
    });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.sessions).toHaveLength(0);
  });

  it('rejects the same address in another case or with spaces', async () => {
    const email = await t.register();
    const response = await t
      .post('/auth/register', { email: `  ${email.toUpperCase()} `, password: PASSWORD })
      .expect(409);
    expect(response.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('creates one row for parallel registrations', async () => {
    const email = t.newEmail();
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => t.post('/auth/register', { email, password: PASSWORD })),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    expect(await t.db.user.count({ where: { email } })).toBe(1);
  });

  it('enforces the password policy and strict bodies', async () => {
    for (const body of [
      { email: t.newEmail(), password: 'short' },
      { email: t.newEmail(), password: 'password1234' },
      { email: t.newEmail(), password: PASSWORD, role: 'admin' },
      { email: 'not-an-email', password: PASSWORD },
    ]) {
      const response = await t.post('/auth/register', body).expect(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('login', () => {
  it('returns tokens and a restricted cookie', async () => {
    const email = await t.register();
    const response = await t.post('/auth/login', { email, password: PASSWORD }).expect(200);
    expect(response.body).toMatchObject({ status: 'authenticated', expiresIn: 600 });
    const [cookie] = response.headers['set-cookie'] as unknown as string[];
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/api/v1/auth');
    const me = await t.get('/users/me', response.body.accessToken as string).expect(200);
    expect(me.body).toMatchObject({ email, twoFactorEnabled: false, backupCodesRemaining: 0 });
  });

  it('answers identically for a wrong password and an unknown email, creating nothing', async () => {
    const email = await t.register();
    const before = await t.db.session.count();
    const wrong = await t
      .post('/auth/login', { email, password: 'wrong password here' })
      .expect(401);
    const unknown = await t
      .post('/auth/login', { email: t.newEmail(), password: PASSWORD })
      .expect(401);
    const strip = (body: { error: { requestId: string } }) => ({ ...body.error, requestId: '' });
    expect(strip(wrong.body)).toEqual(strip(unknown.body));
    expect(wrong.headers['set-cookie']).toBeUndefined();
    expect(await t.db.session.count()).toBe(before);
  });
});

describe('request protection', () => {
  it('rejects a missing or foreign Origin and a missing CSRF header', async () => {
    const send = () => request(t.server).post('/api/v1/auth/login');
    const body = { email: t.newEmail(), password: PASSWORD };
    await send().set('X-CSRF-Protection', '1').send(body).expect(403);
    await send()
      .set('Origin', 'https://evil.example')
      .set('X-CSRF-Protection', '1')
      .send(body)
      .expect(403);
    const response = await send().set('Origin', ORIGIN).send(body).expect(403);
    expect(response.body.error.code).toBe('CSRF_REJECTED');
  });

  it('rejects missing and forged access tokens', async () => {
    await t.get('/users/me').expect(401);
    await t.get('/users/me', 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.').expect(401);
  });

  it('expires access tokens', async () => {
    const account = await t.signUp();
    t.clock.advance(601);
    await t.get('/users/me', account.accessToken).expect(401);
  });
});
