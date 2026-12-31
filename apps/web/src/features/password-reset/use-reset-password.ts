import { useMutation, useQueryClient } from '@tanstack/react-query';
import { passwordService } from '@/services/password';
import { authState } from '@/shared/api';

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
