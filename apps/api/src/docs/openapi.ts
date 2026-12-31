import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import {
  changePasswordSchema,
  confirmTwoFactorSchema,
  CSRF_HEADER,
  forgotPasswordSchema,
  loginSchema,
  reauthenticateSchema,
  registerSchema,
  resetPasswordSchema,
  verifyTwoFactorSchema,
  type ErrorCode,
} from '@auth/contracts';
import { z } from 'zod';

interface Operation {
  summary: string;
  success: number;
  auth?: 'bearer' | 'cookie';
  csrfHeader?: boolean;
  body?: z.ZodType;
  errors?: Partial<Record<number, ErrorCode[]>>;
  limit?: string;
  query?: object[];
  example?: unknown;
}

const tokens = { accessToken: '<jwt>', expiresIn: 600 };
const codes = { backupCodes: ['ABCD-EFGH-IJKL-MNOP', '…9 more'] };

export const OPERATIONS: Record<string, Operation> = {
  'post /api/v1/auth/register': {
    summary: 'Create an account (does not sign in)',
    success: 201,
    body: registerSchema,
    errors: { 409: ['EMAIL_TAKEN'] },
    limit: '5/hour per IP',
    example: { user: { id: '<uuid>', email: 'ada@example.com', createdAt: '2026-01-01T00:00:00.000Z' } },
  },
  'post /api/v1/auth/login': {
    summary: 'Sign in; returns tokens or a two-factor challenge',
    success: 200,
    csrfHeader: true,
    body: loginSchema,
    errors: { 401: ['INVALID_CREDENTIALS'] },
    limit: '30/min per IP, 5/min per IP+email, 30/hour per email',
    example: { status: '2fa_required', challengeToken: '<opaque>', expiresIn: 300 },
  },
  'post /api/v1/auth/2fa/verify': {
    summary: 'Complete a two-factor challenge',
    success: 200,
    csrfHeader: true,
    body: verifyTwoFactorSchema,
    errors: { 401: ['CHALLENGE_INVALID', 'INVALID_CODE'] },
    limit: '5 wrong codes per challenge, 10 per 15 min per user, 30/min per IP',
    example: tokens,
  },
  'post /api/v1/auth/refresh': {
    summary: 'Rotate the refresh cookie and issue an access token',
    success: 200,
    auth: 'cookie',
    csrfHeader: true,
    errors: { 401: ['REFRESH_INVALID'] },
    limit: '30/min per IP',
    example: tokens,
  },
  'post /api/v1/auth/logout': {
    summary: 'End the session of the refresh cookie (idempotent)',
    success: 204,
    auth: 'cookie',
    csrfHeader: true,
    limit: '30/min per IP',
  },
  'post /api/v1/auth/logout-others': {
    summary: 'Revoke every other session',
    success: 200,
    auth: 'bearer',
    limit: '10/min per user',
    example: { revokedCount: 2 },
  },
  'post /api/v1/auth/reauthenticate': {
    summary: 'Confirm identity before one sensitive action (valid 5 min)',
    success: 200,
    auth: 'bearer',
    body: reauthenticateSchema,
    errors: { 403: ['INVALID_CREDENTIALS', 'INVALID_CODE'], 409: ['TWO_FACTOR_NOT_ENABLED'] },
    limit: '5 per 15 min per user',
    example: { reauthenticatedUntil: '2026-01-01T00:05:00.000Z' },
  },
  'post /api/v1/password/forgot': {
    summary: 'Request a reset link (same answer for any email)',
    success: 202,
    body: forgotPasswordSchema,
    limit: '3/hour per email, 10/hour per IP',
    example: { message: 'If an account exists for this email, a reset link has been sent.' },
  },
  'post /api/v1/password/reset': {
    summary: 'Set a new password with a reset token; revokes all sessions',
    success: 204,
    csrfHeader: true,
    body: resetPasswordSchema,
    errors: { 400: ['RESET_TOKEN_INVALID'] },
    limit: '10/hour per IP',
  },
  'post /api/v1/password/change': {
    summary: 'Change password; keeps only this session and replaces its tokens',
    success: 200,
    auth: 'bearer',
    csrfHeader: true,
    body: changePasswordSchema,
    errors: { 400: ['PASSWORD_UNCHANGED'], 403: ['INVALID_CREDENTIALS'] },
    limit: '5 per 15 min per user',
    example: tokens,
  },
  'post /api/v1/2fa/setup': {
    summary: 'Start TOTP setup (needs password re-authentication)',
    success: 200,
    auth: 'bearer',
    errors: { 403: ['REAUTH_REQUIRED'], 409: ['TWO_FACTOR_ALREADY_ENABLED'] },
    limit: '5 per 15 min per user',
    example: { otpauthUri: 'otpauth://totp/…', secret: '<base32>', expiresAt: '2026-01-01T00:10:00.000Z' },
  },
  'post /api/v1/2fa/confirm': {
    summary: 'Enable 2FA with a first code; returns backup codes once',
    success: 200,
    auth: 'bearer',
    body: confirmTwoFactorSchema,
    errors: { 403: ['INVALID_CODE'], 409: ['SETUP_NOT_PENDING', 'TWO_FACTOR_ALREADY_ENABLED'] },
    limit: '5 per 15 min per user',
    example: codes,
  },
  'post /api/v1/2fa/disable': {
    summary: 'Disable 2FA (needs re-authentication)',
    success: 204,
    auth: 'bearer',
    errors: { 403: ['REAUTH_REQUIRED'], 409: ['TWO_FACTOR_NOT_ENABLED'] },
    limit: '5 per 15 min per user',
  },
  'post /api/v1/2fa/backup-codes/regenerate': {
    summary: 'Replace all backup codes (needs re-authentication)',
    success: 200,
    auth: 'bearer',
    errors: { 403: ['REAUTH_REQUIRED'], 409: ['TWO_FACTOR_NOT_ENABLED'] },
    limit: '5/hour per user',
    example: codes,
  },
  'get /api/v1/sessions': {
    summary: 'Own sessions, newest first; query: cursor, limit (1–100)',
    success: 200,
    auth: 'bearer',
    errors: { 400: ['VALIDATION_ERROR'] },
    query: [
      { name: 'cursor', in: 'query', required: false, schema: { type: 'string', format: 'uuid' } },
      {
        name: 'limit',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 1, maximum: 100 },
      },
    ],
    example: { items: [], nextCursor: null },
  },
  'delete /api/v1/sessions/{sessionId}': {
    summary: 'Revoke one own session (idempotent)',
    success: 204,
    auth: 'bearer',
    csrfHeader: true,
    errors: { 400: ['VALIDATION_ERROR'], 404: ['SESSION_NOT_FOUND'] },
    limit: '30/min per user',
  },
  'get /api/v1/users/me': {
    summary: 'Current user',
    success: 200,
    auth: 'bearer',
    example: {
      id: '<uuid>',
      email: 'ada@example.com',
      createdAt: '2026-01-01T00:00:00.000Z',
      twoFactorEnabled: false,
      backupCodesRemaining: 0,
    },
  },
};

export function buildOpenApi(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Secure Authentication API')
    .setDescription(
      'The refresh token travels only in the `refresh_token` cookie (HttpOnly, SameSite=Strict, ' +
        'Path=/api/v1/auth, Secure in production). Unsafe requests need an allowed `Origin`. ' +
        'Errors use `{ error: { code, message, details?, requestId } }`.',
    )
    .addBearerAuth()
    .addCookieAuth('refresh_token')
    .build();
  const document = SwaggerModule.createDocument(app, config);

  for (const [path, item] of Object.entries(document.paths)) {
    for (const [method, operation] of Object.entries(item as Record<string, Record<string, unknown>>)) {
      const spec = OPERATIONS[`${method} ${path}`];
      if (!spec) continue;
      const errors = { ...spec.errors };
      errors[429] = ['RATE_LIMITED'];
      if (spec.body) errors[400] = ['VALIDATION_ERROR', ...(errors[400] ?? [])];
      if (spec.auth === 'bearer') errors[401] = ['UNAUTHENTICATED'];
      if (method !== 'get') errors[403] = ['CSRF_REJECTED', ...(errors[403] ?? [])];

      operation.summary = spec.summary;
      if (spec.limit) operation.description = `Rate limit: ${spec.limit}.`;
      if (spec.auth) operation.security = [{ [spec.auth]: [] }];
      if (spec.query) operation.parameters = spec.query;
      if (spec.csrfHeader) {
        operation.parameters = [
          ...((operation.parameters as unknown[] | undefined) ?? []),
          { name: CSRF_HEADER, in: 'header', required: true, schema: { type: 'string', enum: ['1'] } },
        ];
      }
      if (spec.body) {
        const schema = z.toJSONSchema(spec.body, { io: 'input', unrepresentable: 'any' });
        operation.requestBody = { required: true, content: { 'application/json': { schema } } };
      }
      operation.responses = {
        [spec.success]: {
          description: 'Success',
          ...(spec.example !== undefined && { content: { 'application/json': { example: spec.example } } }),
        },
        ...Object.fromEntries(
          Object.entries(errors).map(([status, list]) => [status, { description: list!.join(', ') }]),
        ),
      };
    }
  }
  return document;
}
