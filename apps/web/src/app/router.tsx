import { Navigate, NavLink, Outlet, type RouteObject } from 'react-router';
import { LogoutButton } from '@/features/auth-logout';
import { ForgotPasswordPage } from '@/pages/forgot-password';
import { LoginPage } from '@/pages/login';
import { RegisterPage } from '@/pages/register';
import { ResetPasswordPage } from '@/pages/reset-password';
import { SecurityPage } from '@/pages/security';
import { SessionsPage } from '@/pages/sessions';
import { bootstrapSession, useAuthStatus, authState } from '@/shared/api';
import { ROUTES } from '@/shared/constants';
import { cn } from '@/shared/lib';
import { Alert, Button, Loading } from '@/shared/ui';

/** Renders the branch only when the auth status matches; redirects otherwise. */
function Guard({ require }: { require: 'authenticated' | 'anonymous' }) {
  const status = useAuthStatus();
  if (status === 'unknown') return <Loading />;
  if (status === 'error') {
    return (
      <div className="mx-auto max-w-sm space-y-3 p-4">
        <Alert tone="error">Cannot reach the server.</Alert>
        <Button
          onClick={() => {
            authState.unknown();
            void bootstrapSession();
          }}
        >
          Try again
        </Button>
      </div>
    );
  }
  if (status !== require)
    return <Navigate replace to={require === 'authenticated' ? ROUTES.login : ROUTES.security} />;
  return <Outlet />;
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn('rounded-md px-3 py-1 text-sm', isActive ? 'bg-slate-900 text-white' : 'hover:bg-slate-100');

function SettingsLayout() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4">
      <nav className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <NavLink to={ROUTES.security} className={navClass}>
          Security
        </NavLink>
        <NavLink to={ROUTES.sessions} className={navClass}>
          Sessions
        </NavLink>
        <span className="ml-auto">
          <LogoutButton />
        </span>
      </nav>
      <main>
        <Outlet />
      </main>
    </div>
  );
}

export const routes: RouteObject[] = [
  {
    element: <Guard require="anonymous" />,
    children: [
      { path: ROUTES.login, element: <LoginPage /> },
      { path: ROUTES.register, element: <RegisterPage /> },
      { path: ROUTES.forgotPassword, element: <ForgotPasswordPage /> },
    ],
  },
  { path: ROUTES.resetPassword, element: <ResetPasswordPage /> },
  {
    element: <Guard require="authenticated" />,
    children: [
      {
        element: <SettingsLayout />,
        children: [
          { path: ROUTES.security, element: <SecurityPage /> },
          { path: ROUTES.sessions, element: <SessionsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate replace to={ROUTES.security} /> },
];
