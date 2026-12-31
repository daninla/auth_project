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
import { http } from '@/shared/api';

/** `lockHeld`: these calls run inside the auth lock. */
export const authService = {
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
