import type { ErrorCode } from '@auth/contracts';

const MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_ERROR: 'The request is invalid',
  RESET_TOKEN_INVALID: 'This reset link is invalid or has expired',
  PASSWORD_UNCHANGED: 'The new password must differ from the current one',
  UNAUTHENTICATED: 'Authentication is required',
  INVALID_CREDENTIALS: 'Invalid email or password',
  INVALID_CODE: 'Invalid code',
  CHALLENGE_INVALID: 'This sign-in attempt has expired, start again',
  REFRESH_INVALID: 'Your session has expired',
  CSRF_REJECTED: 'Request origin was rejected',
  REAUTH_REQUIRED: 'Confirm your identity to continue',
  SESSION_NOT_FOUND: 'Session not found',
  NOT_FOUND: 'Not found',
  EMAIL_TAKEN: 'This email is already registered',
  TWO_FACTOR_ALREADY_ENABLED: 'Two-factor authentication is already enabled',
  TWO_FACTOR_NOT_ENABLED: 'Two-factor authentication is not enabled',
  SETUP_NOT_PENDING: 'Start two-factor setup again',
  RATE_LIMITED: 'Too many attempts, try again later',
  INTERNAL_ERROR: 'Something went wrong',
};

export interface AppErrorOptions {
  message?: string;
  details?: { path: string; message: string }[];
  retryAfterSeconds?: number;
  /** The caller is signed in and failed to prove their identity again. */
  confirmation?: boolean;
  /** The refresh credential is finished and the client should drop it. */
  endsSession?: boolean;
}

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly options: AppErrorOptions = {},
  ) {
    super(options.message ?? MESSAGES[code]);
  }
}
