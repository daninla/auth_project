import type { Session } from '@auth/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SESSIONS_KEY } from '@/entities/session';
import { sessionService } from '@/services/session';
import { authState, withAuthLock } from '@/shared/api';
import { Button } from '@/shared/ui';

function useRevokeSession(session: Session) {
  const queryClient = useQueryClient();
  return useMutation({
    // Revoking the current session clears the cookie, so it must not overlap a refresh.
    mutationFn: () =>
      session.current
        ? withAuthLock(() => sessionService.revoke(session.id, { lockHeld: true }))
        : sessionService.revoke(session.id),
    onSuccess: () => {
      if (!session.current) return queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
      authState.anonymous();
      authState.broadcast('signed-out');
      queryClient.clear();
    },
  });
}

export function RevokeSessionButton({ session }: { session: Session }) {
  const revoke = useRevokeSession(session);
  return (
    <Button variant="outline" size="sm" pending={revoke.isPending} onClick={() => revoke.mutate()}>
      {revoke.isError ? 'Failed, retry' : session.current ? 'Sign out' : 'Revoke'}
    </Button>
  );
}
