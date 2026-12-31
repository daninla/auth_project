import { useState } from 'react';
import { useAction } from '@/shared/lib';
import { passwordService } from '@/services/password';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@auth/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Alert, Button, ErrorAlert, Field } from '@/shared/ui';

export function ForgotPasswordForm() {
  const forgot = useAction();
  const [sent, setSent] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
  });
  if (sent) return <Alert tone="success">{sent}</Alert>;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((values) =>
        forgot.run(async () => setSent((await passwordService.forgot(values)).message)),
      )}
    >
      <ErrorAlert error={forgot.error} />
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        error={formState.errors.email?.message}
        {...register('email')}
      />
      <Button type="submit" className="w-full" pending={forgot.pending}>
        Send reset link
      </Button>
    </form>
  );
}
