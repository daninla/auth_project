import { Link, useNavigate } from 'react-router';
import { RegisterForm } from '@/features/auth-register';
import { ROUTES } from '@/shared/constants';
import { AuthLayout } from '@/shared/ui';

export function RegisterPage() {
  const navigate = useNavigate();
  return (
    <AuthLayout
      title="Create account"
      footer={
        <Link className="underline" to={ROUTES.login}>
          Back to sign in
        </Link>
      }
    >
      <RegisterForm onRegistered={() => navigate(ROUTES.login, { state: { registered: true } })} />
    </AuthLayout>
  );
}
