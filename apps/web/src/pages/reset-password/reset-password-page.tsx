import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ResetPasswordForm } from '@/features/password-reset';
import { ROUTES } from '@/shared/constants';
import { Alert, AuthLayout } from '@/shared/ui';

export function ResetPasswordPage() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'));

  // Remove the token from the address bar and history.
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, []);

  return (
    <AuthLayout
      title="Choose a new password"
      footer={
        <Link className="underline" to={ROUTES.login}>
          Go to sign in
        </Link>
      }
    >
      {token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <Alert tone="error">This link is incomplete. Request a new one.</Alert>
      )}
    </AuthLayout>
  );
}
