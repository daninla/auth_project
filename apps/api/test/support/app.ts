import 'reflect-metadata';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import { ConsoleLogger } from '@nestjs/common';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { generateSync } from 'otplib';
import pg from 'pg';
import request, { type Response } from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { Clock } from '../../src/common/clock.js';
import { AppConfig } from '../../src/platform/config/config.js';
import { Database } from '../../src/platform/database/database.js';
import { setupApp } from '../../src/setup-app.js';
import { TEST_DATABASE_URL } from './database-url.js';

export const ORIGIN = 'http://localhost:5173';
export const PASSWORD = 'correct horse battery staple';

export class TestClock extends Clock {
  private time = Math.floor(Date.now() / 30_000) * 30_000;
  now(): Date {
    return new Date(this.time);
  }
  advance(seconds: number): void {
    this.time += seconds * 1000;
  }
}

export function testEnv(overrides: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'test',
    DATABASE_URL: TEST_DATABASE_URL,
    WEB_ORIGIN: ORIGIN,
    JWT_SECRET: 'test-only-jwt-secret-test-only-jwt-secret',
    TOTP_ENCRYPTION_KEYS: JSON.stringify({ t1: Buffer.alloc(32, 7).toString('base64') }),
    TOTP_ACTIVE_KEY_ID: 't1',
    PASSWORD_RESET_DELIVERY: 'file',
    RATE_LIMIT_MULTIPLIER: '1000',
    ...overrides,
  };
}

export interface Account {
  email: string;
  accessToken: string;
  cookie: string;
}

export async function createTestApp(
  overrides: Record<string, string> = {},
  options: { logs?: boolean } = {},
) {
  const outbox = await mkdtemp(join(tmpdir(), 'auth-outbox-'));
  const clock = new TestClock();
  const config = AppConfig.load(testEnv({ DEV_OUTBOX_DIR: outbox, ...overrides }));
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.register(config, clock)],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    ...(!options.logs && { logger: false as const }),
  });
  // The testing module silences ordinary log levels.
  if (options.logs) app.useLogger(new ConsoleLogger());
  setupApp(app, config);
  await app.listen(0);
  const server = app.getHttpServer() as Server;
  const db = app.get(Database).prisma;

  const post = (
    path: string,
    body: object = {},
    options: { token?: string; cookie?: string } = {},
  ) => {
    const call = request(server)
      .post(`/api/v1${path}`)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Protection', '1');
    if (options.token) void call.set('Authorization', `Bearer ${options.token}`);
    if (options.cookie) void call.set('Cookie', options.cookie);
    return call.send(body);
  };
  const get = (path: string, token?: string) => {
    const call = request(server).get(`/api/v1${path}`);
    return token ? call.set('Authorization', `Bearer ${token}`) : call;
  };
  const del = (path: string, token: string) =>
    request(server)
      .delete(`/api/v1${path}`)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Protection', '1')
      .set('Authorization', `Bearer ${token}`);

  const cookieOf = (response: Response): string => {
    const header = response.headers['set-cookie'] as unknown as string[] | undefined;
    return header?.find((value) => value.startsWith('refresh_token='))?.split(';')[0] ?? '';
  };

  let sequence = 0;
  const newEmail = () => `user${Date.now()}-${++sequence}@example.test`;

  const register = async (email = newEmail(), password = PASSWORD) => {
    await post('/auth/register', { email, password }).expect(201);
    return email;
  };
  const login = async (email: string, password = PASSWORD): Promise<Account> => {
    const response = await post('/auth/login', { email, password }).expect(200);
    return { email, accessToken: response.body.accessToken as string, cookie: cookieOf(response) };
  };
  const signUp = async () => login(await register());

  /** A TOTP code from an independent library; advances the clock so the step is unused. */
  const totp = (secret: string) => {
    clock.advance(30);
    return generateSync({ secret, epoch: Math.floor(clock.now().getTime() / 1000) });
  };

  const enableTwoFactor = async (account: Account) => {
    await post(
      '/auth/reauthenticate',
      { method: 'password', password: PASSWORD },
      { token: account.accessToken },
    ).expect(200);
    const setup = await post('/2fa/setup', {}, { token: account.accessToken }).expect(200);
    const secret = setup.body.secret as string;
    const confirmed = await post(
      '/2fa/confirm',
      { code: totp(secret) },
      { token: account.accessToken },
    ).expect(200);
    return { secret, backupCodes: confirmed.body.backupCodes as string[] };
  };
  const challenge = async (email: string, password = PASSWORD) => {
    const response = await post('/auth/login', { email, password }).expect(200);
    return response.body.challengeToken as string;
  };

  const resetTokenFor = async (email: string): Promise<string | undefined> => {
    const files = (await readdir(outbox)).sort().reverse();
    for (const file of files) {
      const message = JSON.parse(await readFile(join(outbox, file), 'utf8')) as {
        email: string;
        link: string;
      };
      if (message.email === email) return message.link.split('#token=')[1];
    }
    return undefined;
  };

  const close = async () => {
    await app.close();
    await rm(outbox, { recursive: true, force: true });
  };

  /**
   * Holds a row lock from a second connection so that concurrent requests pile up on it,
   * then releases them together.
   */
  const contend = async (
    lockSql: string,
    params: unknown[],
    requests: () => PromiseLike<Response>[],
  ): Promise<Response[]> => {
    const blocker = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await blocker.connect();
    try {
      await blocker.query('BEGIN');
      await blocker.query(lockSql, params);
      const calls = requests();
      const results = Promise.all(calls.map((call) => Promise.resolve(call)));
      for (let attempt = 0; ; attempt++) {
        // Activity statistics are otherwise frozen for the length of the transaction.
        await blocker.query('SELECT pg_stat_clear_snapshot()');
        const { rows } = await blocker.query(
          "SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'",
        );
        if (rows[0].waiting >= calls.length) break;
        if (attempt > 200) {
          throw new Error(`Only ${rows[0].waiting} of ${calls.length} requests reached the lock`);
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      await blocker.query('COMMIT');
      return await results;
    } finally {
      await blocker.end();
    }
  };

  return {
    contend,
    app,
    server,
    db,
    clock,
    post,
    get,
    del,
    cookieOf,
    newEmail,
    register,
    login,
    signUp,
    totp,
    enableTwoFactor,
    challenge,
    resetTokenFor,
    close,
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
