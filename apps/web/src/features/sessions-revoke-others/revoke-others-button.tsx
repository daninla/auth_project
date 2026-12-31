import { Alert, Button, ErrorAlert } from '@/shared/ui';
import { useRevokeOtherSessions } from './use-revoke-other-sessions';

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
