import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { type Session } from '@auth/contracts';
import { authState, withAuthLock } from '@/shared/api';
import { SESSIONS_KEY } from '@/shared/constants';
import { sessionService } from './session.service';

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

export const useSessions = () =>
  useInfiniteQuery({
    queryKey: SESSIONS_KEY,
    queryFn: ({ pageParam }) => sessionService.list(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
