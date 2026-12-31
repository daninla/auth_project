import { useQuery } from '@tanstack/react-query';
import { CURRENT_USER_KEY } from '@/shared/constants';
import type { CurrentUser } from '@auth/contracts';
import { http } from '@/shared/api';

const requests = {
  getMe: async () => (await http.get<CurrentUser>('/users/me')).data,
};

/** Requests and the hooks around them. Same object, so hooks see a replaced request. */
export const userService = Object.assign(requests, {
  useMe: () => useQuery({ queryKey: CURRENT_USER_KEY, queryFn: requests.getMe }),
});
