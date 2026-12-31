import { useInfiniteQuery } from '@tanstack/react-query';
import { sessionService } from '@/services/session';
import { SESSIONS_KEY } from './constants';

export const useSessions = () =>
  useInfiniteQuery({
    queryKey: SESSIONS_KEY,
    queryFn: ({ pageParam }) => sessionService.list(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
