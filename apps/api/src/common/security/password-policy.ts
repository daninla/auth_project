import { AppError } from '../app-error.js';

// Common choices that already satisfy the 12-character minimum.
const BLOCKLIST = new Set([
  '123456789012',
  '1234567890123',
  '000000000000',
  '111111111111',
  'aaaaaaaaaaaa',
  'password1234',
  'password12345',
  'password123456',
  'passwordpassword',
  'password!123',
  'qwertyuiop12',
  'qwertyuiop123',
  'qwerty123456',
  '1q2w3e4r5t6y',
  '1qaz2wsx3edc',
  'iloveyou1234',
  'administrator',
  'adminadmin123',
  'welcome12345',
  'letmein123456',
  'changeme1234',
  'football1234',
  'monkey123456',
  'superman1234',
  'trustno1trustno1',
]);

const COMMON_WORDS =
  /^(password|passw0rd|qwerty|qwertyuiop|letmein|welcome|admin|administrator|iloveyou|monkey|dragon|football|superman|sunshine|princess|changeme|secret)[\d\W_]*$/;
const SEQUENCES = ['01234567890', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm'].map(
  (run) => run.repeat(Math.ceil(128 / run.length) + 1),
);

function isPredictable(value: string): boolean {
  const reversed = [...value].reverse().join('');
  return (
    BLOCKLIST.has(value) ||
    COMMON_WORDS.test(value) ||
    /^(.{1,4})\1+.{0,3}$/.test(value) ||
    SEQUENCES.some((run) => run.includes(value) || run.includes(reversed))
  );
}

/** Length limits live in the contract schema; these checks need server context. */
export function assertAcceptablePassword(
  password: string,
  email: string,
  field = 'password',
): void {
  const lowered = password.toLowerCase();
  if (isPredictable(lowered) || lowered === email) {
    throw new AppError('VALIDATION_ERROR', {
      details: [{ path: field, message: 'This password is too common' }],
    });
  }
}
