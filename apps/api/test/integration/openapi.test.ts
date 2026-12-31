import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildOpenApi, OPERATIONS } from '../../src/docs/openapi.js';
import { createTestApp, type TestApp } from '../support/app.js';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(async () => t.close());

describe('OpenAPI document', () => {
  it('describes exactly the routes the application serves', () => {
    const served = Object.entries(buildOpenApi(t.app).paths).flatMap(([path, item]) =>
      Object.keys(item as object).map((method) => `${method} ${path}`),
    );
    expect(served.sort()).toEqual(Object.keys(OPERATIONS).sort());
  });
});
