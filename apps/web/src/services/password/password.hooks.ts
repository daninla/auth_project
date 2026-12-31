import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ChangePasswordInput } from '@auth/contracts';
import { authState, withAuthLock } from '@/shared/api';
import { SESSIONS_KEY } from '@/shared/constants';
import { passwordService } from './password.service';

export const useForgotPassword = () => useMutation({ mutationFn: passwordService.forgot });

export function useResetPassword(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ newPassword }: { newPassword: string }) =>
      passwordService.reset({ token, newPassword }),
    gcTime: 0,
    onSuccess: () => {
      // The server revoked every session, including any in this browser.
      authState.anonymous();
      authState.broadcast('signed-out');
      queryClient.clear();
    },
  });
}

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
