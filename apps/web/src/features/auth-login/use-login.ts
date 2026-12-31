import type { LoginInput } from '@auth/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authService } from '@/services/auth';
import { authState, withAuthLock } from '@/shared/api';

export function useLogin(onChallenge: (challengeToken: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => withAuthLock(() => authService.login(input)),
    gcTime: 0,
    onSuccess: (result) => {
      if (result.status === '2fa_required') return onChallenge(result.challengeToken);
      queryClient.clear();
      authState.authenticated(result.accessToken);
      authState.broadcast('signed-in');
    },
  });
}
