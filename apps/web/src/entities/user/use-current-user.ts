import { useQuery } from '@tanstack/react-query';
import { userService } from '@/services/user';
import { CURRENT_USER_KEY } from './constants';

export const useCurrentUser = () =>
  useQuery({ queryKey: CURRENT_USER_KEY, queryFn: userService.getMe });
