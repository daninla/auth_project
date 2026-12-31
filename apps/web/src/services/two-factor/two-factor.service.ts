import type {
  BackupCodesResponse,
  ConfirmTwoFactorInput,
  TwoFactorSetupResponse,
} from '@auth/contracts';
import { http } from '@/shared/api';

export const twoFactorService = {
  setup: async () => (await http.post<TwoFactorSetupResponse>('/2fa/setup', {})).data,
  confirm: async (input: ConfirmTwoFactorInput) =>
    (await http.post<BackupCodesResponse>('/2fa/confirm', input)).data,
  disable: async () => {
    await http.post('/2fa/disable', {});
  },
  regenerateBackupCodes: async () =>
    (await http.post<BackupCodesResponse>('/2fa/backup-codes/regenerate', {})).data,
};
