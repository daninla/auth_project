export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'RESET_TOKEN_INVALID',
  'PASSWORD_UNCHANGED',
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'INVALID_CODE',
  'CHALLENGE_INVALID',
  'REFRESH_INVALID',
  'CSRF_REJECTED',
  'REAUTH_REQUIRED',
  'SESSION_NOT_FOUND',
  'NOT_FOUND',
  'EMAIL_TAKEN',
  'TWO_FACTOR_ALREADY_ENABLED',
  'TWO_FACTOR_NOT_ENABLED',
  'SETUP_NOT_PENDING',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ErrorEnvelope {
  error: {
    code: ErrorCode;
    message: string;
    details?: { path: string; message: string }[];
    requestId: string;
  };
}

export const CSRF_HEADER = 'X-CSRF-Protection';
export const CSRF_HEADER_VALUE = '1';
