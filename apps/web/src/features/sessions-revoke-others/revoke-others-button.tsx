import { useState } from 'react';
import { useAction } from '@/shared/lib';
import { authService } from '@/services/auth';
import { Alert, Button, ErrorAlert } from '@/shared/ui';

export function RevokeOtherSessionsButton() {
  const revoke = useAction();
  const [revokedCount, setRevokedCount] = useState<number | null>(null);
  return (
    <div className="space-y-2">
      <ErrorAlert error={revoke.error} />
      {revokedCount !== null && (
        <Alert tone="success">Signed out {revokedCount} other session(s).</Alert>
      )}
      <Button
        variant="destructive"
        pending={revoke.pending}
        onClick={() =>
          revoke.run(async () => {
            setRevokedCount(null);
            setRevokedCount((await authService.logoutOthers()).revokedCount);
          })
        }
      >
        Sign out other devices
      </Button>
    </div>
  );
}
