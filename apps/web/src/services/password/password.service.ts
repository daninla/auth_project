import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  MessageResponse,
  ResetPasswordInput,
  Tokens,
} from '@auth/contracts';
import { http } from '@/shared/api';

export const passwordService = {
  forgot: async (input: ForgotPasswordInput) =>
    (await http.post<MessageResponse>('/password/forgot', input)).data,
  reset: async (input: ResetPasswordInput) => {
    await http.post('/password/reset', input);
  },
  /** Must be called inside the auth lock: it replaces the refresh cookie. */
  change: async (input: ChangePasswordInput) =>
    (await http.post<Tokens>('/password/change', input, { lockHeld: true })).data,
};
