import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authService } from '@/services/auth';
import { authState, withAuthLock } from '@/shared/api';
import { Button } from '@/shared/ui';

export function LogoutButton() {
  const queryClient = useQueryClient();
  const logout = useMutation({
    mutationFn: () => withAuthLock(authService.logout),
    onSuccess: () => {
      authState.anonymous();
      authState.broadcast('signed-out');
      queryClient.clear();
    },
  });
  return (
    <Button variant="outline" size="sm" pending={logout.isPending} onClick={() => logout.mutate()}>
      {logout.isError ? 'Sign out failed, retry' : 'Sign out'}
    </Button>
  );
}
