import { AppError } from '../../common/app-error.js';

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

/** Length limits live in the contract schema; these checks need server context. */
export function assertAcceptablePassword(
  password: string,
  email: string,
  field = 'password',
): void {
  const lowered = password.toLowerCase();
  if (BLOCKLIST.has(lowered) || lowered === email) {
    throw new AppError('VALIDATION_ERROR', {
      details: [{ path: field, message: 'This password is too common' }],
    });
  }
}
