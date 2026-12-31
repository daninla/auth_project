import type { Session, SessionListResponse } from '@auth/contracts';
import {
  type InfiniteData,
  useInfiniteQuery,
  type UseInfiniteQueryResult,
} from '@tanstack/react-query';
import { authState, http, queryClient, withAuthLock } from '@/shared/api';
import { SESSIONS_KEY } from '@/shared/constants';

const path = (sessionId: string) => `/sessions/${encodeURIComponent(sessionId)}`;

export const sessionService = {
  list: async (cursor?: string) =>
    (await http.get<SessionListResponse>('/sessions', { params: { cursor } })).data,
  useList: (): UseInfiniteQueryResult<InfiniteData<SessionListResponse>> =>
    useInfiniteQuery({
      queryKey: SESSIONS_KEY,
      queryFn: ({ pageParam }) => sessionService.list(pageParam),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
  revoke: async ({ id, current }: Pick<Session, 'id' | 'current'>) => {
    if (!current) {
      await http.delete(path(id));
      await queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
      return;
    }
    // Revoking the current session clears the cookie, so it must not overlap a refresh.
    await withAuthLock(() => http.delete(path(id), { lockHeld: true }));
    authState.anonymous();
    authState.broadcast('signed-out');
    queryClient.clear();
  },
};
