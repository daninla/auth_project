import { RevokeSessionButton } from '@/features/session-revoke';
import { RevokeOtherSessionsButton } from '@/features/sessions-revoke-others';
import { SessionItem, useSessions } from '@/entities/session';
import { Button, Card, ErrorAlert, Loading } from '@/shared/ui';

export function SessionsPage() {
  const sessions = useSessions();
  const items = sessions.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Sessions</h1>
      <Card
        title="Devices and history"
        description="Revoked and expired sessions are kept for 90 days."
      >
        <RevokeOtherSessionsButton />
        <ErrorAlert error={sessions.error} />
        {sessions.isPending && <Loading />}
        {sessions.data && items.length === 0 && (
          <p className="text-sm text-slate-500">No sessions yet.</p>
        )}
        <ul className="divide-y divide-slate-200">
          {items.map((session) => (
            <SessionItem
              key={session.id}
              session={session}
              action={session.status === 'active' && <RevokeSessionButton session={session} />}
            />
          ))}
        </ul>
        {sessions.hasNextPage && (
          <Button
            variant="outline"
            pending={sessions.isFetchingNextPage}
            onClick={() => sessions.fetchNextPage()}
          >
            Load more
          </Button>
        )}
      </Card>
    </div>
  );
}
