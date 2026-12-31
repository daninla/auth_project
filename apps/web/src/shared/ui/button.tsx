import type { ComponentProps } from 'react';
import { Button as ShadcnButton } from './shadcn/button';

export type ButtonProps = ComponentProps<typeof ShadcnButton> & { pending?: boolean };

export function Button({ pending, disabled, children, type = 'button', ...props }: ButtonProps) {
  return (
    <ShadcnButton type={type} disabled={disabled || pending} aria-busy={pending} {...props}>
      {children}
      {pending && <span aria-hidden>…</span>}
    </ShadcnButton>
  );
}
