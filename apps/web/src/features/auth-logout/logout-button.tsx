import { authService } from '@/services/auth';
import { Button } from '@/shared/ui';

export function LogoutButton() {
  const logout = authService.useLogout();
  return (
    <Button variant="outline" size="sm" pending={logout.isPending} onClick={() => logout.mutate()}>
      {logout.isError ? 'Sign out failed, retry' : 'Sign out'}
    </Button>
  );
}
