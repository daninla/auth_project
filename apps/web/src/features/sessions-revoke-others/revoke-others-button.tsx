import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SESSIONS_KEY } from '@/entities/session';
import { authService } from '@/services/auth';
import { Alert, Button, ErrorAlert } from '@/shared/ui';

function useRevokeOtherSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authService.logoutOthers,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
  });
}

export function RevokeOtherSessionsButton() {
  const revoke = useRevokeOtherSessions();
  return (
    <div className="space-y-2">
      <ErrorAlert error={revoke.error} />
      {revoke.data && (
        <Alert tone="success">Signed out {revoke.data.revokedCount} other session(s).</Alert>
      )}
      <Button variant="destructive" pending={revoke.isPending} onClick={() => revoke.mutate()}>
        Sign out other devices
      </Button>
    </div>
  );
}
