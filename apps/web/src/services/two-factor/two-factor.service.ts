import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CURRENT_USER_KEY } from '@/shared/constants';
import type {
  BackupCodesResponse,
  ConfirmTwoFactorInput,
  TwoFactorSetupResponse,
} from '@auth/contracts';
import { http } from '@/shared/api';

const requests = {
  setup: async () => (await http.post<TwoFactorSetupResponse>('/2fa/setup', {})).data,
  confirm: async (input: ConfirmTwoFactorInput) =>
    (await http.post<BackupCodesResponse>('/2fa/confirm', input)).data,
  disable: async () => {
    await http.post('/2fa/disable', {});
  },
  regenerateBackupCodes: async () =>
    (await http.post<BackupCodesResponse>('/2fa/backup-codes/regenerate', {})).data,
};

/** Requests and the hooks around them. Same object, so hooks see a replaced request. */
export const twoFactorService = Object.assign(requests, {
  useSetup() {
    const queryClient = useQueryClient();
    const setup = useMutation({ mutationFn: requests.setup, gcTime: 0 });
    const confirm = useMutation({
      mutationFn: requests.confirm,
      gcTime: 0,
      // Not awaited: the codes are sent once and must not wait on another request.
      onSuccess: () => void queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY }),
    });
    const reset = () => {
      setup.reset();
      confirm.reset();
    };
    return { setup, confirm, reset };
  },

  useDisable() {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: requests.disable,
      onSuccess: () => queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY }),
    });
  },

  useRegenerateBackupCodes() {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: requests.regenerateBackupCodes,
      gcTime: 0,
      // Not awaited: the codes are sent once and must not wait on another request.
      onSuccess: () => void queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY }),
    });
  },
});
