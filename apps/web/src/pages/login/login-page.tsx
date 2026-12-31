import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { LoginForm } from '@/features/auth-login';
import { VerifyTwoFactorForm } from '@/features/auth-verify-2fa';
import { ROUTES } from '@/shared/constants';
import { Alert, AuthLayout } from '@/shared/ui';

export function LoginPage() {
  const registered = Boolean((useLocation().state as { registered?: boolean } | null)?.registered);
  // Kept only in memory: a reload returns to the password step.
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (challengeToken) {
    return (
      <AuthLayout title="Two-factor verification">
        <VerifyTwoFactorForm
          challengeToken={challengeToken}
          onExpired={(message) => {
            setChallengeToken(null);
            setNotice(message);
          }}
        />
      </AuthLayout>
    );
  }
  return (
    <AuthLayout
      title="Sign in"
      footer={
        <>
          <p>
            <Link className="underline" to={ROUTES.forgotPassword}>
              Forgot password?
            </Link>
          </p>
          <p>
            No account?{' '}
            <Link className="underline" to={ROUTES.register}>
              Create one
            </Link>
          </p>
        </>
      }
    >
      {registered && <Alert tone="success">Account created. Sign in to continue.</Alert>}
      {notice && <Alert tone="error">{notice}</Alert>}
      <LoginForm
        onChallenge={(token) => {
          setNotice(null);
          setChallengeToken(token);
        }}
      />
    </AuthLayout>
  );
}
