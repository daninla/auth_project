import type { ReactNode } from 'react';
import { toApiError } from '../api';
import { cn } from '../lib';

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
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('rounded-md border p-3 text-sm', TONES[tone])}
    >
      {children}
    </div>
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
    <p role="status" className="p-4 text-sm text-slate-500">
      {label}…
    </p>
  );
}

export function Badge({
  tone,
  children,
}: {
  tone: 'success' | 'error' | 'info';
  children: ReactNode;
}) {
  return (
    <span className={cn('rounded-full border px-2 py-0.5 text-xs font-medium', TONES[tone])}>
      {children}
    </span>
  );
}
