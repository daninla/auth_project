import { useRevokeSession } from '@/services/session';
import type { Session } from '@auth/contracts';
import { Button } from '@/shared/ui';

export function RevokeSessionButton({ session }: { session: Session }) {
  const revoke = useRevokeSession(session);
  return (
    <Button variant="outline" size="sm" pending={revoke.isPending} onClick={() => revoke.mutate()}>
      {revoke.isError ? 'Failed, retry' : session.current ? 'Sign out' : 'Revoke'}
    </Button>
  );
}
