import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CURRENT_USER_KEY } from '@/shared/constants';
import { twoFactorService } from './two-factor.service';

export function useTwoFactorSetup() {
  const queryClient = useQueryClient();
  const setup = useMutation({ mutationFn: twoFactorService.setup, gcTime: 0 });
  const confirm = useMutation({
    mutationFn: twoFactorService.confirm,
    gcTime: 0,
    // Not awaited: the codes are sent once and must not wait on another request.
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY }),
  });
  const reset = () => {
    setup.reset();
    confirm.reset();
  };
  return { setup, confirm, reset };
}

export function useDisableTwoFactor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: twoFactorService.disable,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY }),
  });
}

export function useRegenerateBackupCodes() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: twoFactorService.regenerateBackupCodes,
    gcTime: 0,
    // Not awaited: the codes are sent once and must not wait on another request.
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY }),
  });
}
