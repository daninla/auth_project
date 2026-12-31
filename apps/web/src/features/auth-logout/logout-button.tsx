import { useAction } from '@/shared/lib';
import { authService } from '@/services/auth';
import { Button } from '@/shared/ui';

export function LogoutButton() {
  const logout = useAction();
  return (
    <Button
      variant="outline"
      size="sm"
      pending={logout.pending}
      onClick={() => logout.run(() => authService.logout())}
    >
      {logout.error ? 'Sign out failed, retry' : 'Sign out'}
    </Button>
  );
}
