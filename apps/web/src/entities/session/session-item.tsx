import type { Session } from '@auth/contracts';
import type { ReactNode } from 'react';
import { formatDateTime } from '@/shared/lib';
import { Badge } from '@/shared/ui';
import { STATUS_LABELS } from './constants';

export function SessionItem({ session, action }: { session: Session; action?: ReactNode }) {
  const name = `${session.browser ?? 'Unknown browser'} on ${session.deviceName ?? 'unknown device'}`;
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{name}</span>
          <Badge tone={session.status === 'active' ? 'success' : 'info'}>
            {STATUS_LABELS[session.status]}
          </Badge>
          {session.current && <Badge tone="success">This device</Badge>}
        </div>
        <p className="text-sm text-slate-500">
          IP {session.ipAddress ?? 'unknown'} · signed in {formatDateTime(session.createdAt)} · last
          active {formatDateTime(session.lastActivityAt)}
          {session.revokedAt && ` · revoked ${formatDateTime(session.revokedAt)}`}
        </p>
      </div>
      {action}
    </li>
  );
}
