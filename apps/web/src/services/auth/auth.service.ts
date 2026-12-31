import type {
  LoginInput,
  LoginResponse,
  LogoutOthersResponse,
  ReauthenticateInput,
  ReauthenticateResponse,
  RegisterInput,
  RegisterResponse,
  Tokens,
  VerifyTwoFactorInput,
} from '@auth/contracts';
import { authState, http, queryClient, withAuthLock } from '@/shared/api';
import { SESSIONS_KEY } from '@/shared/constants';

/** Drops the previous account's cache and tells the other tabs. */
function signedIn(accessToken: string) {
  queryClient.clear();
  authState.authenticated(accessToken);
  authState.broadcast('signed-in');
}

export const authService = {
  register: async (input: RegisterInput) =>
    (await http.post<RegisterResponse>('/auth/register', input)).data,
  login: async (input: LoginInput) => {
    const result = await withAuthLock(
      async () =>
        (await http.post<LoginResponse>('/auth/login', input, { skipRefresh: true })).data,
    );
    if (result.status === 'authenticated') signedIn(result.accessToken);
    return result;
  },
  verifyTwoFactor: async (input: VerifyTwoFactorInput) => {
    const { accessToken } = await withAuthLock(
      async () => (await http.post<Tokens>('/auth/2fa/verify', input, { skipRefresh: true })).data,
    );
    signedIn(accessToken);
  },
  /** Called by the HTTP client, which already holds the auth lock. */
  refresh: async () => (await http.post<Tokens>('/auth/refresh', {}, { skipRefresh: true })).data,
  logout: async () => {
    await withAuthLock(() => http.post('/auth/logout', {}, { skipRefresh: true }));
    authState.anonymous();
    authState.broadcast('signed-out');
    queryClient.clear();
  },
  logoutOthers: async () => {
    const { data } = await http.post<LogoutOthersResponse>('/auth/logout-others', {});
    await queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
    return data;
  },
  reauthenticate: async (input: ReauthenticateInput) =>
    (await http.post<ReauthenticateResponse>('/auth/reauthenticate', input)).data,
};
