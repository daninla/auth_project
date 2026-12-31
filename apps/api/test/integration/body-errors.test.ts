import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, ORIGIN, type TestApp } from '../support/app.js';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(async () => t.close());

describe('unreadable request bodies', () => {
  it.each([
    ['invalid JSON', '{"email":', 400],
    ['a body over 16 kB', JSON.stringify({ email: 'a'.repeat(17_000) }), 413],
  ])('answers %s with the standard envelope and headers', async (_, body, status) => {
    const response = await request(t.server)
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'application/json')
      .send(body);
    expect(response.status).toBe(status);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.body.error.requestId).toBe(response.headers['x-request-id']);
    expect(response.body.error.code).toEqual(expect.any(String));
    expect(response.text).not.toContain('at ');
  });
});
