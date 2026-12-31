import type { ChangePasswordInput } from '@auth/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SESSIONS_KEY } from '@/entities/session';
import { passwordService } from '@/services/password';
import { authState, withAuthLock } from '@/shared/api';

export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    // The new token is stored before the lock is released.
    mutationFn: (input: ChangePasswordInput) =>
      withAuthLock(async () => {
        const tokens = await passwordService.change(input);
        authState.authenticated(tokens.accessToken);
      }),
    gcTime: 0,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
  });
}
