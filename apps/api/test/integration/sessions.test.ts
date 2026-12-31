import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../support/app.js';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(async () => t.close());

const refresh = (cookie: string) => t.post('/auth/refresh', {}, { cookie });

describe('refresh rotation', () => {
  it('rotates the token and keeps the session', async () => {
    const account = await t.signUp();
    const response = await refresh(account.cookie).expect(200);
    expect(t.cookieOf(response)).not.toBe(account.cookie);
    await t.get('/users/me', response.body.accessToken as string).expect(200);
  });

  it('revokes only the affected session when a used token returns', async () => {
    const account = await t.signUp();
    const other = await t.login(account.email);
    const rotated = await refresh(account.cookie).expect(200);

    const replay = await refresh(account.cookie).expect(401);
    expect(replay.body.error.code).toBe('REFRESH_INVALID');
    await refresh(t.cookieOf(rotated)).expect(401);
    await t.get('/users/me', rotated.body.accessToken as string).expect(401);
    await t.get('/users/me', other.accessToken).expect(200);
  });

  it('treats a concurrent double refresh as reuse', async () => {
    const account = await t.signUp();
    const responses = await Promise.all([refresh(account.cookie), refresh(account.cookie)]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 401]);
    const winner = responses.find((r) => r.status === 200)!;
    await refresh(t.cookieOf(winner)).expect(401);
  });

  it('expires idle sessions', async () => {
    const account = await t.signUp();
    t.clock.advance(7 * 86400 + 1);
    await refresh(account.cookie).expect(401);
  });

  it('never lets rotation pass the absolute lifetime', async () => {
    let { cookie } = await t.signUp();
    for (let i = 0; i < 4; i++) {
      t.clock.advance(6 * 86400);
      cookie = t.cookieOf(await refresh(cookie).expect(200));
    }
    t.clock.advance(6 * 86400 + 1);
    await refresh(cookie).expect(401);
  });
});

describe('logout and session management', () => {
  it('logout ends the session even after the access token expired, and is idempotent', async () => {
    const account = await t.signUp();
    t.clock.advance(3600);
    await t.post('/auth/logout', {}, { cookie: account.cookie }).expect(204);
    await t.post('/auth/logout', {}, { cookie: account.cookie }).expect(204);
    await refresh(account.cookie).expect(401);
  });

  it('lists only active sessions, newest first, with pagination', async () => {
    const first = await t.signUp();
    t.clock.advance(1);
    const second = await t.login(first.email);
    t.clock.advance(1);
    const third = await t.login(first.email);
    await t.post('/auth/logout', {}, { cookie: second.cookie }).expect(204);

    const page = await t.get('/sessions?limit=1', third.accessToken).expect(200);
    expect(page.body.items).toMatchObject([{ current: true }]);
    const next = await t
      .get(`/sessions?limit=1&cursor=${page.body.nextCursor}`, third.accessToken)
      .expect(200);
    expect(next.body).toMatchObject({ items: [{ current: false }], nextCursor: null });
  });

  it('continues paging after the last row of a page is revoked', async () => {
    const first = await t.signUp();
    t.clock.advance(1);
    const second = await t.login(first.email);
    t.clock.advance(1);
    const third = await t.login(first.email);
    const page = await t.get('/sessions?limit=2', third.accessToken).expect(200);
    await t.del(`/sessions/${page.body.nextCursor}`, third.accessToken).expect(204);

    const next = await t
      .get(`/sessions?limit=2&cursor=${page.body.nextCursor}`, third.accessToken)
      .expect(200);
    expect(next.body.items).toHaveLength(1);
    await t.get('/users/me', second.accessToken).expect(401);
  });

  it('revokes one session and rejects it immediately', async () => {
    const account = await t.signUp();
    const other = await t.login(account.email);
    const list = await t.get('/sessions', account.accessToken).expect(200);
    const target = (list.body.items as { id: string; current: boolean }[]).find((s) => !s.current)!;

    await t.del(`/sessions/${target.id}`, account.accessToken).expect(204);
    await t.del(`/sessions/${target.id}`, account.accessToken).expect(204);
    await t.get('/users/me', other.accessToken).expect(401);
    await refresh(other.cookie).expect(401);
    await t.get('/users/me', account.accessToken).expect(200);
  });

  it('logs out other devices only', async () => {
    const account = await t.signUp();
    const other = await t.login(account.email);
    const response = await t
      .post('/auth/logout-others', {}, { token: account.accessToken })
      .expect(200);
    expect(response.body.revokedCount).toBe(1);
    await t.get('/users/me', other.accessToken).expect(401);
    await t.get('/users/me', account.accessToken).expect(200);
  });

  it("does not reveal or touch another user's session", async () => {
    const owner = await t.signUp();
    const intruder = await t.signUp();
    const list = await t.get('/sessions', owner.accessToken).expect(200);
    const id = list.body.items[0].id as string;

    const response = await t.del(`/sessions/${id}`, intruder.accessToken).expect(404);
    expect(response.body.error.code).toBe('SESSION_NOT_FOUND');
    await t.get('/users/me', owner.accessToken).expect(200);
  });

  it('cleanup removes only long-ended sessions', async () => {
    const { CleanupJob } = await import('../../src/app.module.js');
    const old = await t.signUp();
    await t.post('/auth/logout', {}, { cookie: old.cookie }).expect(204);
    t.clock.advance(91 * 86400);
    const fresh = await t.login(old.email);
    await t.app.get(CleanupJob).run();
    const list = await t.get('/sessions', fresh.accessToken).expect(200);
    expect(list.body.items).toHaveLength(1);
  });
});
