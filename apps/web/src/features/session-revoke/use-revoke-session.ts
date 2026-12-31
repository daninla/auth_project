import type { Session } from '@auth/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SESSIONS_KEY } from '@/entities/session';
import { sessionService } from '@/services/session';
import { authState, withAuthLock } from '@/shared/api';

export function useRevokeSession(session: Session) {
  const queryClient = useQueryClient();
  return useMutation({
    // Revoking the current session clears the cookie, so it must not overlap a refresh.
    mutationFn: () =>
      session.current
        ? withAuthLock(() => sessionService.revoke(session.id, { lockHeld: true }))
        : sessionService.revoke(session.id),
    onSuccess: () => {
      if (!session.current) return queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
      authState.anonymous();
      authState.broadcast('signed-out');
      queryClient.clear();
    },
  });
}
