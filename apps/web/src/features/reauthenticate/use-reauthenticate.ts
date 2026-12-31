import type { ReauthenticateInput } from '@auth/contracts';
import { useMutation } from '@tanstack/react-query';
import { authService } from '@/services/auth';

export const useReauthenticate = (onConfirmed: () => void) =>
  useMutation({
    mutationFn: (input: ReauthenticateInput) => authService.reauthenticate(input),
    gcTime: 0,
    onSuccess: onConfirmed,
  });
