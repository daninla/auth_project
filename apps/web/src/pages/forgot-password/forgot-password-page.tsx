import { Link } from 'react-router';
import { ForgotPasswordForm } from '@/features/password-forgot';
import { ROUTES } from '@/shared/constants';
import { AuthLayout } from '@/shared/ui';

export function ForgotPasswordPage() {
  return (
    <AuthLayout
      title="Reset your password"
      footer={
        <Link className="underline" to={ROUTES.login}>
          Back to sign in
        </Link>
      }
    >
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
