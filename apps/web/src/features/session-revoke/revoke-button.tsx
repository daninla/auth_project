import { useAction } from '@/shared/lib';
import { sessionService } from '@/services/session';
import type { Session } from '@auth/contracts';
import { Button } from '@/shared/ui';

export function RevokeSessionButton({ session }: { session: Session }) {
  const revoke = useAction();
  return (
    <Button
      variant="outline"
      size="sm"
      pending={revoke.pending}
      onClick={() => revoke.run(() => sessionService.revoke(session))}
    >
      {revoke.error ? 'Failed, retry' : session.current ? 'Sign out' : 'Revoke'}
    </Button>
  );
}
