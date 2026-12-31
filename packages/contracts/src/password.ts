import { z } from 'zod';
import { emailSchema, newPasswordSchema, opaqueTokenSchema, passwordSchema } from './common.js';

export const forgotPasswordSchema = z.strictObject({ email: emailSchema });
export const resetPasswordSchema = z.strictObject({
  token: opaqueTokenSchema,
  newPassword: newPasswordSchema,
});
export const changePasswordSchema = z.strictObject({
  currentPassword: passwordSchema,
  newPassword: newPasswordSchema,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export interface MessageResponse {
  message: string;
}
