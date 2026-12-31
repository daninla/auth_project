import type { CurrentUser } from '@auth/contracts';
import { http } from '@/shared/api';

export const userService = {
  getMe: async () => (await http.get<CurrentUser>('/users/me')).data,
};
