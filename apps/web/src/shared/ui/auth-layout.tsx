import type { ReactNode } from 'react';

export function AuthLayout({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-6 p-4">
      <h1 className="text-center text-2xl font-semibold">{title}</h1>
      <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        {children}
      </div>
      {footer && <div className="space-y-1 text-center text-sm text-slate-600">{footer}</div>}
    </main>
  );
}
