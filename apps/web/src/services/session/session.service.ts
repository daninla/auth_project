import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Session, SessionListResponse } from '@auth/contracts';
import { authState, withAuthLock, http } from '@/shared/api';
import { SESSIONS_KEY } from '@/shared/constants';

const requests = {
  list: async (cursor?: string) =>
    (await http.get<SessionListResponse>('/sessions', { params: { cursor } })).data,
  /** Pass `lockHeld` when calling inside the auth lock. */
  revoke: async (sessionId: string, options: { lockHeld?: boolean } = {}) => {
    await http.delete(`/sessions/${encodeURIComponent(sessionId)}`, options);
  },
};

/** Requests and the hooks around them. Same object, so hooks see a replaced request. */
export const sessionService = Object.assign(requests, {
  useRevoke(session: Session) {
    const queryClient = useQueryClient();
    return useMutation({
      // Revoking the current session clears the cookie, so it must not overlap a refresh.
      mutationFn: () =>
        session.current
          ? withAuthLock(() => requests.revoke(session.id, { lockHeld: true }))
          : requests.revoke(session.id),
      onSuccess: () => {
        if (!session.current) return queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
        authState.anonymous();
        authState.broadcast('signed-out');
        queryClient.clear();
      },
    });
  },

  useList: () =>
    useInfiniteQuery({
      queryKey: SESSIONS_KEY,
      queryFn: ({ pageParam }) => requests.list(pageParam),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
});
