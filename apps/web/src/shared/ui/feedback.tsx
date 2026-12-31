import type { ReactNode } from 'react';
import { toApiError } from '../api';
import { Alert as ShadcnAlert, AlertDescription } from './shadcn/alert';
import { Badge as ShadcnBadge } from './shadcn/badge';

const TONES = {
  error: 'border-red-200 bg-red-50 text-red-800',
  success: 'border-green-200 bg-green-50 text-green-800',
  info: 'border-slate-200 bg-slate-50 text-slate-700',
};

export function Alert({
  tone = 'info',
  children,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
}) {
  return (
    <ShadcnAlert role={tone === 'error' ? 'alert' : 'status'} className={TONES[tone]}>
      <AlertDescription className="text-current">{children}</AlertDescription>
    </ShadcnAlert>
  );
}

/** Shows the server's message and field details for a failed request. */
export function ErrorAlert({ error }: { error: unknown }) {
  if (!error) return null;
  const { message, details } = toApiError(error);
  return (
    <Alert tone="error">
      {message}
      {details.map((detail) => (
        <div key={`${detail.path}-${detail.message}`}>{detail.message}</div>
      ))}
    </Alert>
  );
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <p role="status" className="text-muted-foreground p-4 text-sm">
      {label}…
    </p>
  );
}

export function Badge({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <ShadcnBadge variant="outline" className={TONES[tone]}>
      {children}
    </ShadcnBadge>
  );
}
