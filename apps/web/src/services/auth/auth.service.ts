import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  LoginInput,
  ReauthenticateInput,
  RegisterInput,
  VerifyTwoFactorInput,
  LoginResponse,
  LogoutOthersResponse,
  ReauthenticateResponse,
  RegisterResponse,
  Tokens,
} from '@auth/contracts';
import { authState, toApiError, withAuthLock, http } from '@/shared/api';
import { SESSIONS_KEY } from '@/shared/constants';

/** `lockHeld`: these calls run inside the auth lock. */
const requests = {
  register: async (input: RegisterInput) =>
    (await http.post<RegisterResponse>('/auth/register', input)).data,
  login: async (input: LoginInput) =>
    (await http.post<LoginResponse>('/auth/login', input, { skipRefresh: true })).data,
  verifyTwoFactor: async (input: VerifyTwoFactorInput) =>
    (await http.post<Tokens>('/auth/2fa/verify', input, { skipRefresh: true })).data,
  refresh: async () => (await http.post<Tokens>('/auth/refresh', {}, { skipRefresh: true })).data,
  logout: async () => {
    await http.post('/auth/logout', {}, { skipRefresh: true });
  },
  logoutOthers: async () => (await http.post<LogoutOthersResponse>('/auth/logout-others', {})).data,
  reauthenticate: async (input: ReauthenticateInput) =>
    (await http.post<ReauthenticateResponse>('/auth/reauthenticate', input)).data,
};

/** Requests and the hooks around them. Same object, so hooks see a replaced request. */
export const authService = Object.assign(requests, {
  useLogin(onChallenge: (challengeToken: string) => void) {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: (input: LoginInput) => withAuthLock(() => requests.login(input)),
      gcTime: 0,
      onSuccess: (result) => {
        if (result.status === '2fa_required') return onChallenge(result.challengeToken);
        queryClient.clear();
        authState.authenticated(result.accessToken);
        authState.broadcast('signed-in');
      },
    });
  },

  useVerifyTwoFactor(onExpired: (message: string) => void) {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: (input: VerifyTwoFactorInput) =>
        withAuthLock(() => requests.verifyTwoFactor(input)),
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
  },

  useRegister: (onRegistered: () => void) =>
    useMutation({
      mutationFn: (input: RegisterInput) => requests.register(input),
      gcTime: 0,
      onSuccess: onRegistered,
    }),

  useLogout() {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: () => withAuthLock(requests.logout),
      onSuccess: () => {
        authState.anonymous();
        authState.broadcast('signed-out');
        queryClient.clear();
      },
    });
  },

  useReauthenticate: (onConfirmed: () => void) =>
    useMutation({
      mutationFn: (input: ReauthenticateInput) => requests.reauthenticate(input),
      gcTime: 0,
      onSuccess: onConfirmed,
    }),

  useLogoutOthers() {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: requests.logoutOthers,
      onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
    });
  },
});
