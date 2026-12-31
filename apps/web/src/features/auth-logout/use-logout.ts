import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authService } from '@/services/auth';
import { authState, withAuthLock } from '@/shared/api';

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => withAuthLock(authService.logout),
    onSuccess: () => {
      authState.anonymous();
      authState.broadcast('signed-out');
      queryClient.clear();
    },
  });
}
