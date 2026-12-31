import { z } from 'zod';

export const AUTH_METHOD = {
  PASSWORD: 'password',
  TOTP: 'totp',
  BACKUP_CODE: 'backup_code',
} as const;

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(254));

export const passwordSchema = z.string().min(1, 'Password is required').max(PASSWORD_MAX_LENGTH);

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH);

export const totpCodeSchema = z
  .string()
  .max(32)
  .transform((value) => value.replace(/\s/g, ''))
  .pipe(z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'));

export const backupCodeSchema = z
  .string()
  .max(64)
  .transform((value) => value.replace(/[\s-]/g, '').toUpperCase())
  .pipe(z.string().regex(/^[A-Z2-7]{16}$/, 'Enter a valid backup code'));

export const opaqueTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
