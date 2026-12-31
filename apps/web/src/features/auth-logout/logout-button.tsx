import { Button } from '@/shared/ui';
import { useLogout } from './use-logout';

export function LogoutButton() {
  const logout = useLogout();
  return (
    <Button variant="outline" size="sm" pending={logout.isPending} onClick={() => logout.mutate()}>
      {logout.isError ? 'Sign out failed, retry' : 'Sign out'}
    </Button>
  );
}
