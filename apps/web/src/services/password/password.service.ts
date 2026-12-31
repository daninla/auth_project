import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  MessageResponse,
  ResetPasswordInput,
  Tokens,
} from '@auth/contracts';
import { authState, withAuthLock, http } from '@/shared/api';
import { SESSIONS_KEY } from '@/shared/constants';

const requests = {
  forgot: async (input: ForgotPasswordInput) =>
    (await http.post<MessageResponse>('/password/forgot', input)).data,
  reset: async (input: ResetPasswordInput) => {
    await http.post('/password/reset', input);
  },
  /** Must be called inside the auth lock: it replaces the refresh cookie. */
  change: async (input: ChangePasswordInput) =>
    (await http.post<Tokens>('/password/change', input, { lockHeld: true })).data,
};

/** Requests and the hooks around them. Same object, so hooks see a replaced request. */
export const passwordService = Object.assign(requests, {
  useForgot: () => useMutation({ mutationFn: requests.forgot }),

  useReset(token: string) {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: ({ newPassword }: { newPassword: string }) =>
        requests.reset({ token, newPassword }),
      gcTime: 0,
      onSuccess: () => {
        // The server revoked every session, including any in this browser.
        authState.anonymous();
        authState.broadcast('signed-out');
        queryClient.clear();
      },
    });
  },

  useChange() {
    const queryClient = useQueryClient();
    return useMutation({
      // The new token is stored before the lock is released.
      mutationFn: (input: ChangePasswordInput) =>
        withAuthLock(async () => {
          const tokens = await requests.change(input);
          authState.authenticated(tokens.accessToken);
        }),
      gcTime: 0,
      onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
    });
  },
});
