import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CURRENT_USER_KEY } from '@/entities/user';
import { twoFactorService } from '@/services/two-factor';

export function useTwoFactorSetup() {
  const queryClient = useQueryClient();
  const setup = useMutation({ mutationFn: twoFactorService.setup, gcTime: 0 });
  const confirm = useMutation({
    mutationFn: twoFactorService.confirm,
    gcTime: 0,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY }),
  });
  const reset = () => {
    setup.reset();
    confirm.reset();
  };
  return { setup, confirm, reset };
}
