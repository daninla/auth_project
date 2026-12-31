import type { ComponentProps } from 'react';
import { Button as ShadcnButton } from './shadcn/button';

export type ButtonProps = ComponentProps<typeof ShadcnButton> & { pending?: boolean };

/** shadcn Button with a pending state; defaults to `type="button"`. */
export function Button({ pending, disabled, children, type = 'button', ...props }: ButtonProps) {
  return (
    <ShadcnButton type={type} disabled={disabled || pending} aria-busy={pending} {...props}>
      {children}
      {pending && <span aria-hidden>…</span>}
    </ShadcnButton>
  );
}
