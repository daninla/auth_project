import type { VerifyTwoFactorInput } from '@auth/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authService } from '@/services/auth';
import { authState, toApiError, withAuthLock } from '@/shared/api';

export function useVerifyTwoFactor(onExpired: (message: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: VerifyTwoFactorInput) =>
      withAuthLock(() => authService.verifyTwoFactor(input)),
    gcTime: 0,
    onSuccess: ({ accessToken }) => {
      queryClient.clear();
      authState.authenticated(accessToken);
      authState.broadcast('signed-in');
    },
    onError: (error) => {
      const { code, message } = toApiError(error);
      if (code === 'CHALLENGE_INVALID') onExpired(message);
    },
  });
}
