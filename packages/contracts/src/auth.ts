import { z } from 'zod';
import {
  AUTH_METHOD,
  backupCodeSchema,
  emailSchema,
  newPasswordSchema,
  opaqueTokenSchema,
  passwordSchema,
  totpCodeSchema,
} from './common.js';

export const registerSchema = z.strictObject({ email: emailSchema, password: newPasswordSchema });
export const loginSchema = z.strictObject({ email: emailSchema, password: passwordSchema });

export const verifyTwoFactorSchema = z.discriminatedUnion('method', [
  z.strictObject({
    challengeToken: opaqueTokenSchema,
    method: z.literal(AUTH_METHOD.TOTP),
    code: totpCodeSchema,
  }),
  z.strictObject({
    challengeToken: opaqueTokenSchema,
    method: z.literal(AUTH_METHOD.BACKUP_CODE),
    code: backupCodeSchema,
  }),
]);

export const reauthenticateSchema = z.discriminatedUnion('method', [
  z.strictObject({ method: z.literal(AUTH_METHOD.PASSWORD), password: passwordSchema }),
  z.strictObject({ method: z.literal(AUTH_METHOD.TOTP), code: totpCodeSchema }),
]);

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type VerifyTwoFactorInput = z.infer<typeof verifyTwoFactorSchema>;
export type ReauthenticateInput = z.infer<typeof reauthenticateSchema>;

export interface Tokens {
  accessToken: string;
  /** Seconds. */
  expiresIn: number;
}

export type LoginResponse =
  | ({ status: 'authenticated' } & Tokens)
  | { status: '2fa_required'; challengeToken: string; expiresIn: number };

export interface RegisterResponse {
  user: { id: string; email: string; createdAt: string };
}

export interface ReauthenticateResponse {
  reauthenticatedUntil: string;
}

export interface LogoutOthersResponse {
  revokedCount: number;
}
