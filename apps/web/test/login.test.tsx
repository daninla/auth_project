import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VerifyTwoFactorForm } from '@/features/auth-verify-2fa';
import { LoginPage } from '@/pages/login';
import { authService } from '@/services/auth';
import { authState } from '@/shared/api';
import { renderWithApp } from './render';

beforeEach(() => authState.anonymous());

async function submitPassword(user: ReturnType<typeof renderWithApp>['user']) {
  await user.type(screen.getByLabelText('Email'), 'Ada@Example.com');
  await user.type(screen.getByLabelText('Password'), 'correct horse battery');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('login', () => {
  it('validates before calling the server', async () => {
    const login = vi.spyOn(authService, 'login');
    const { user } = renderWithApp(<LoginPage />);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter a valid email address')).toBeDefined();
    expect(login).not.toHaveBeenCalled();
  });

  it('asks for the second factor before signing in', async () => {
    const challengeToken = 'c'.repeat(43);
    const login = vi
      .spyOn(authService, 'login')
      .mockResolvedValue({ status: '2fa_required', challengeToken, expiresIn: 300 });
    const verify = vi
      .spyOn(authService, 'verifyTwoFactor')
      .mockResolvedValue({ accessToken: 't', expiresIn: 600 });
    const { user } = renderWithApp(<LoginPage />);

    await submitPassword(user);
    expect(login.mock.calls[0]?.[0]).toMatchObject({ email: 'ada@example.com' });
    expect(authState.getStatus()).toBe('anonymous');

    await user.type(await screen.findByLabelText('Authentication code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    await waitFor(() => expect(authState.getStatus()).toBe('authenticated'));
    expect(verify).toHaveBeenCalledWith({ challengeToken, method: 'totp', code: '123456' });
  });

  it('accepts an authenticator code typed with a space', async () => {
    const verify = vi
      .spyOn(authService, 'verifyTwoFactor')
      .mockResolvedValue({ accessToken: 'access', expiresIn: 600 });
    const { user } = renderWithApp(
      <VerifyTwoFactorForm challengeToken={'a'.repeat(43)} onExpired={() => {}} />,
    );
    await user.type(screen.getByLabelText('Authentication code'), '123 456');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    await waitFor(() =>
      expect(verify).toHaveBeenCalledWith(expect.objectContaining({ code: '123456' })),
    );
  });

  it('accepts a backup code in any formatting', async () => {
    vi.spyOn(authService, 'login').mockResolvedValue({
      status: '2fa_required',
      challengeToken: 'c'.repeat(43),
      expiresIn: 300,
    });
    const verify = vi
      .spyOn(authService, 'verifyTwoFactor')
      .mockResolvedValue({ accessToken: 't', expiresIn: 600 });
    const { user } = renderWithApp(<LoginPage />);
    await submitPassword(user);
    await user.click(await screen.findByRole('button', { name: 'Use a backup code' }));
    await user.type(screen.getByLabelText('Backup code'), 'abcd-efgh-ijkl-mnop');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    await waitFor(() => expect(verify).toHaveBeenCalled());
    expect(verify.mock.calls[0]?.[0]).toMatchObject({
      method: 'backup_code',
      code: 'ABCDEFGHIJKLMNOP',
    });
  });
});
