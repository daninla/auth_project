import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  type LoginInput,
  type ReauthenticateInput,
  type RegisterInput,
  type VerifyTwoFactorInput,
} from '@auth/contracts';
import { authState, toApiError, withAuthLock } from '@/shared/api';
import { SESSIONS_KEY } from '@/shared/constants';
import { authService } from './auth.service';

export function useLogin(onChallenge: (challengeToken: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => withAuthLock(() => authService.login(input)),
    gcTime: 0,
    onSuccess: (result) => {
      if (result.status === '2fa_required') return onChallenge(result.challengeToken);
      queryClient.clear();
      authState.authenticated(result.accessToken);
      authState.broadcast('signed-in');
    },
  });
}

export function useVerifyTwoFactor(onExpired: (message: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: VerifyTwoFactorInput) =>
      withAuthLock(() => authService.verifyTwoFactor(input)),
    gcTime: 0,
    onSuccess: ({ accessToken }) => {
      queryClient.clear();
      authState.authenticated(accessToken);
      authState.broadcast('signed-in');
    },
    onError: (error) => {
      const { code, message } = toApiError(error);
      if (code === 'CHALLENGE_INVALID') onExpired(message);
    },
  });
}

export const useRegister = (onRegistered: () => void) =>
  useMutation({
    mutationFn: (input: RegisterInput) => authService.register(input),
    gcTime: 0,
    onSuccess: onRegistered,
  });

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => withAuthLock(authService.logout),
    onSuccess: () => {
      authState.anonymous();
      authState.broadcast('signed-out');
      queryClient.clear();
    },
  });
}

export const useReauthenticate = (onConfirmed: () => void) =>
  useMutation({
    mutationFn: (input: ReauthenticateInput) => authService.reauthenticate(input),
    gcTime: 0,
    onSuccess: onConfirmed,
  });

export function useRevokeOtherSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authService.logoutOthers,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
  });
}
