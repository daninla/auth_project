import { z } from 'zod';
import { totpCodeSchema } from './common.js';

export const confirmTwoFactorSchema = z.strictObject({ code: totpCodeSchema });
export type ConfirmTwoFactorInput = z.infer<typeof confirmTwoFactorSchema>;

export interface TwoFactorSetupResponse {
  otpauthUri: string;
  secret: string;
  expiresAt: string;
}

export interface BackupCodesResponse {
  backupCodes: string[];
}
