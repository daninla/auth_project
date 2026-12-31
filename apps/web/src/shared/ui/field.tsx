import { useId, type ComponentProps } from 'react';
import { Input } from './shadcn/input';
import { Label } from './shadcn/label';

type FieldProps = ComponentProps<typeof Input> & { label: string; error?: string };

export function Field({ label, error, ...props }: FieldProps) {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
      />
      {error && (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
