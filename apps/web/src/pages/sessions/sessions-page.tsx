import { sessionService } from '@/services/session';
import { RevokeSessionButton } from '@/features/session-revoke';
import { RevokeOtherSessionsButton } from '@/features/sessions-revoke-others';
import { SessionItem } from '@/entities/session';
import { Button, Card, ErrorAlert, Loading } from '@/shared/ui';

export function SessionsPage() {
  const sessions = sessionService.useList();
  const items = sessions.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Sessions</h1>
      <Card title="Active sessions">
        <RevokeOtherSessionsButton />
        <ErrorAlert error={sessions.error} />
        {sessions.isPending && <Loading />}
        {sessions.data && items.length === 0 && (
          <p className="text-sm text-slate-500">No active sessions.</p>
        )}
        <ul className="divide-y divide-slate-200">
          {items.map((session) => (
            <SessionItem
              key={session.id}
              session={session}
              action={<RevokeSessionButton session={session} />}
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
