import type { CurrentUser } from '@auth/contracts';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { http } from '@/shared/api';
import { CURRENT_USER_KEY } from '@/shared/constants';

export const userService = {
  getMe: async () => (await http.get<CurrentUser>('/users/me')).data,
  useMe: (): UseQueryResult<CurrentUser> =>
    useQuery({ queryKey: CURRENT_USER_KEY, queryFn: () => userService.getMe() }),
};
