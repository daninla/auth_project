import type { RegisterInput } from '@auth/contracts';
import { useMutation } from '@tanstack/react-query';
import { authService } from '@/services/auth';

export const useRegister = (onRegistered: () => void) =>
  useMutation({
    mutationFn: (input: RegisterInput) => authService.register(input),
    gcTime: 0,
    onSuccess: onRegistered,
  });
