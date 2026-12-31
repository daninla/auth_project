import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VerifyTwoFactorForm } from '@/features/auth-verify-2fa';
import { LoginPage } from '@/pages/login';
import { authState, http } from '@/shared/api';
import { renderWithApp } from './render';

beforeEach(() => authState.anonymous());

/** Fakes only the network, so the service still stores the token and status. */
function fakeApi(replies: Record<string, unknown>) {
  const post = vi.spyOn(http, 'post').mockImplementation(async (url) => ({ data: replies[url] }));
  const bodies = (url: string) =>
    post.mock.calls.filter((call) => call[0] === url).map((c) => c[1]);
  return { post, bodies };
}

const CHALLENGE = { status: '2fa_required', challengeToken: 'c'.repeat(43), expiresIn: 300 };
const TOKENS = { accessToken: 't', expiresIn: 600 };

async function submitPassword(user: ReturnType<typeof renderWithApp>['user']) {
  await user.type(screen.getByLabelText('Email'), 'Ada@Example.com');
  await user.type(screen.getByLabelText('Password'), 'correct horse battery');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('login', () => {
  it('validates before calling the server', async () => {
    const { post } = fakeApi({});
    const { user } = renderWithApp(<LoginPage />);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter a valid email address')).toBeDefined();
    expect(post).not.toHaveBeenCalled();
  });

  it('asks for the second factor before signing in', async () => {
    const { bodies } = fakeApi({ '/auth/login': CHALLENGE, '/auth/2fa/verify': TOKENS });
    const { user } = renderWithApp(<LoginPage />);

    await submitPassword(user);
    expect(bodies('/auth/login')[0]).toMatchObject({ email: 'ada@example.com' });
    expect(authState.getStatus()).toBe('anonymous');

    await user.type(await screen.findByLabelText('Authentication code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    await waitFor(() => expect(authState.getStatus()).toBe('authenticated'));
    expect(bodies('/auth/2fa/verify')).toEqual([
      { challengeToken: CHALLENGE.challengeToken, method: 'totp', code: '123456' },
    ]);
  });

  it('accepts an authenticator code typed with a space', async () => {
    const { bodies } = fakeApi({ '/auth/2fa/verify': TOKENS });
    const { user } = renderWithApp(
      <VerifyTwoFactorForm challengeToken={'a'.repeat(43)} onExpired={() => {}} />,
    );
    await user.type(screen.getByLabelText('Authentication code'), '123 456');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    await waitFor(() => expect(bodies('/auth/2fa/verify')[0]).toMatchObject({ code: '123456' }));
  });

  it('accepts a backup code in any formatting', async () => {
    const { bodies } = fakeApi({ '/auth/login': CHALLENGE, '/auth/2fa/verify': TOKENS });
    const { user } = renderWithApp(<LoginPage />);
    await submitPassword(user);
    await user.click(await screen.findByRole('button', { name: 'Use a backup code' }));
    await user.type(screen.getByLabelText('Backup code'), 'abcd-efgh-ijkl-mnop');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    await waitFor(() => expect(bodies('/auth/2fa/verify')).toHaveLength(1));
    expect(bodies('/auth/2fa/verify')[0]).toMatchObject({
      method: 'backup_code',
      code: 'ABCDEFGHIJKLMNOP',
    });
  });
});
