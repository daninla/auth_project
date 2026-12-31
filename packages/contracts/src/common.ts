import { z } from 'zod';

/** How a user proves who they are; the `method` field of 2FA and re-authentication requests. */
export const AUTH_METHOD = {
  PASSWORD: 'password',
  TOTP: 'totp',
  BACKUP_CODE: 'backup_code',
} as const;

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/** ASCII only; trimmed and lowercased before validation. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(254));

/** Existing password: only bounded, never policy-checked. */
export const passwordSchema = z.string().min(1, 'Password is required').max(PASSWORD_MAX_LENGTH);

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH);

/** Spaces are ignored: authenticator apps show the code as "123 456". */
export const totpCodeSchema = z
  .string()
  .max(32)
  .transform((value) => value.replace(/\s/g, ''))
  .pipe(z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'));

/** 16 base32 characters; case, spaces and hyphens are ignored. */
export const backupCodeSchema = z
  .string()
  .max(64)
  .transform((value) => value.replace(/[\s-]/g, '').toUpperCase())
  .pipe(z.string().regex(/^[A-Z2-7]{16}$/, 'Enter a valid backup code'));

export const opaqueTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
