import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SESSIONS_KEY } from '@/entities/session';
import { authService } from '@/services/auth';

export function useRevokeOtherSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authService.logoutOthers,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
  });
}
