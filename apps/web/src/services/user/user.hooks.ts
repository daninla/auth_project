import { useQuery } from '@tanstack/react-query';
import { CURRENT_USER_KEY } from '@/shared/constants';
import { userService } from './user.service';

export const useCurrentUser = () =>
  useQuery({ queryKey: CURRENT_USER_KEY, queryFn: userService.getMe });
