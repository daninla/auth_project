import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authService } from '@/services/auth';
import { authState, withAuthLock } from '@/shared/api';
import { Button } from '@/shared/ui';

function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => withAuthLock(authService.logout),
    onSuccess: () => {
      authState.anonymous();
      authState.broadcast('signed-out');
      queryClient.clear();
    },
  });
}

export function LogoutButton() {
  const logout = useLogout();
  return (
    <Button variant="outline" size="sm" pending={logout.isPending} onClick={() => logout.mutate()}>
      {logout.isError ? 'Sign out failed, retry' : 'Sign out'}
    </Button>
  );
}
