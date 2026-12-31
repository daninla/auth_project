import type { Session } from '@auth/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { beforeEach, describe, expect, it } from 'vitest';
import { RevokeSessionButton } from '@/features/session-revoke';
import { authService } from '@/services/auth';
import { passwordService } from '@/services/password';
import { userService } from '@/services/user';
import { authState, configureAuth, http, refreshSession, withAuthLock } from '@/shared/api';

let refreshCalls = 0;
let seen: string[] = [];

const reply = (config: InternalAxiosRequestConfig, status: number, data: unknown) => {
  const response = { config, status, data, headers: {}, statusText: '' };
  if (status < 400) return Promise.resolve(response);
  return Promise.reject(new AxiosError('failed', undefined, config, undefined, response));
};
const failure = (code: string) => ({ error: { code, message: code, requestId: 'r' } });

/** A server that only accepts the access token issued by the latest refresh. */
beforeEach(() => {
  refreshCalls = 0;
  seen = [];
  authState.authenticated('expired');
  configureAuth(authService.refresh);
  http.defaults.adapter = async (config) => {
    seen.push(config.url!);
    if (config.url === '/auth/refresh') {
      refreshCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return reply(config, 200, { accessToken: 'fresh', expiresIn: 600 });
    }
    if (config.headers.get('Authorization') !== 'Bearer fresh')
      return reply(config, 401, failure('UNAUTHENTICATED'));
    if (config.url === '/password/change')
      return reply(config, 200, { accessToken: 'fresh', expiresIn: 600 });
    return reply(config, 200, { ok: true });
  };
});

describe('token refresh', () => {
  it('runs once for concurrent requests and retries each of them', async () => {
    await Promise.all([userService.getMe(), userService.getMe(), userService.getMe()]);
    expect(refreshCalls).toBe(1);
    expect(seen.filter((url) => url === '/users/me')).toHaveLength(6);
  });

  it('does not deadlock when a request made under the lock has an expired token', async () => {
    const input = { currentPassword: 'old', newPassword: 'a brand new passphrase' };
    await expect(withAuthLock(() => passwordService.change(input))).resolves.toMatchObject({
      accessToken: 'fresh',
    });
    expect(refreshCalls).toBe(1);
    // The lock was released.
    await refreshSession();
    expect(refreshCalls).toBe(2);
  });

  it('signs out when the refresh token is rejected', async () => {
    http.defaults.adapter = (config) =>
      reply(
        config,
        401,
        failure(config.url === '/auth/refresh' ? 'REFRESH_INVALID' : 'UNAUTHENTICATED'),
      );
    await expect(userService.getMe()).rejects.toThrow();
    expect(authState.getStatus()).toBe('anonymous');
    expect(authState.getToken()).toBeNull();
  });

  it('does not refresh after a wrong password', async () => {
    authState.authenticated('fresh');
    http.defaults.adapter = (config) => reply(config, 403, failure('INVALID_CREDENTIALS'));
    await expect(
      authService.reauthenticate({ method: 'password', password: 'nope' }),
    ).rejects.toThrow();
    expect(refreshCalls).toBe(0);
    expect(authState.getStatus()).toBe('authenticated');
  });
});

describe('revoking the current session', () => {
  it('does not deadlock when the access token has expired', async () => {
    const queryClient = new QueryClient();
    const session = { id: 'current', current: true } as Session;
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={queryClient}>
        <RevokeSessionButton session={session} />
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(authState.getStatus()).toBe('anonymous'), { timeout: 2000 });
    expect(refreshCalls).toBe(1);
  });
});
