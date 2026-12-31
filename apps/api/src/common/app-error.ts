import type { ErrorCode } from '@auth/contracts';

const DEFAULTS: Record<ErrorCode, [status: number, message: string]> = {
  VALIDATION_ERROR: [400, 'The request is invalid'],
  RESET_TOKEN_INVALID: [400, 'This reset link is invalid or has expired'],
  PASSWORD_UNCHANGED: [400, 'The new password must differ from the current one'],
  UNAUTHENTICATED: [401, 'Authentication is required'],
  INVALID_CREDENTIALS: [401, 'Invalid email or password'],
  INVALID_CODE: [401, 'Invalid code'],
  CHALLENGE_INVALID: [401, 'This sign-in attempt has expired, start again'],
  REFRESH_INVALID: [401, 'Your session has expired'],
  CSRF_REJECTED: [403, 'Request origin was rejected'],
  REAUTH_REQUIRED: [403, 'Confirm your identity to continue'],
  SESSION_NOT_FOUND: [404, 'Session not found'],
  NOT_FOUND: [404, 'Not found'],
  EMAIL_TAKEN: [409, 'This email is already registered'],
  TWO_FACTOR_ALREADY_ENABLED: [409, 'Two-factor authentication is already enabled'],
  TWO_FACTOR_NOT_ENABLED: [409, 'Two-factor authentication is not enabled'],
  SETUP_NOT_PENDING: [409, 'Start two-factor setup again'],
  RATE_LIMITED: [429, 'Too many attempts, try again later'],
  INTERNAL_ERROR: [500, 'Something went wrong'],
};

export interface AppErrorOptions {
  status?: number;
  message?: string;
  details?: { path: string; message: string }[];
  retryAfterSeconds?: number;
  clearRefreshCookie?: boolean;
}

export class AppError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    readonly options: AppErrorOptions = {},
  ) {
    super(options.message ?? DEFAULTS[code][1]);
    this.status = options.status ?? DEFAULTS[code][0];
  }
}
