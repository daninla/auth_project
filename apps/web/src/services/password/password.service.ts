import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  MessageResponse,
  ResetPasswordInput,
  Tokens,
} from '@auth/contracts';
import { authState, http, queryClient, withAuthLock } from '@/shared/api';
import { SESSIONS_KEY } from '@/shared/constants';

export const passwordService = {
  forgot: async (input: ForgotPasswordInput) =>
    (await http.post<MessageResponse>('/password/forgot', input)).data,
  reset: async (input: ResetPasswordInput) => {
    await http.post('/password/reset', input);
    // The server revoked every session, including any in this browser.
    authState.anonymous();
    authState.broadcast('signed-out');
    queryClient.clear();
  },
  /** Takes the auth lock itself (it replaces the refresh cookie), so never call it inside one. */
  change: async (input: ChangePasswordInput) => {
    // The new token is stored before the lock is released.
    await withAuthLock(async () => {
      const { data } = await http.post<Tokens>('/password/change', input, { lockHeld: true });
      authState.authenticated(data.accessToken);
    });
    await queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
  },
};
