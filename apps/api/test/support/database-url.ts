export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://auth:auth_local_only@127.0.0.1:5433/auth_test';

if (!new URL(TEST_DATABASE_URL).pathname.includes('_test')) {
  throw new Error('Refusing to run tests against a database whose name lacks "_test"');
}
