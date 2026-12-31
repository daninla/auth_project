import type {
  BackupCodesResponse,
  ConfirmTwoFactorInput,
  TwoFactorSetupResponse,
} from '@auth/contracts';
import { http, queryClient } from '@/shared/api';
import { CURRENT_USER_KEY } from '@/shared/constants';

const refreshUser = () => queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY });

export const twoFactorService = {
  setup: async () => (await http.post<TwoFactorSetupResponse>('/2fa/setup', {})).data,
  confirm: async (input: ConfirmTwoFactorInput) => {
    const { data } = await http.post<BackupCodesResponse>('/2fa/confirm', input);
    void refreshUser();
    return data;
  },
  disable: async () => {
    await http.post('/2fa/disable', {});
    await refreshUser();
  },
  regenerateBackupCodes: async () => {
    const { data } = await http.post<BackupCodesResponse>('/2fa/backup-codes/regenerate', {});
    void refreshUser();
    return data;
  },
};
