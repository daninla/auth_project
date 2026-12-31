import { forgotPasswordSchema, type ForgotPasswordInput } from '@auth/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { passwordService } from '@/services/password';
import { Alert, Button, ErrorAlert, Field } from '@/shared/ui';

export function ForgotPasswordForm() {
  const forgot = useMutation({ mutationFn: passwordService.forgot });
  const { register, handleSubmit, formState } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
  });
  if (forgot.data) return <Alert tone="success">{forgot.data.message}</Alert>;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((values) => forgot.mutate(values))}
    >
      <ErrorAlert error={forgot.error} />
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        error={formState.errors.email?.message}
        {...register('email')}
      />
      <Button type="submit" className="w-full" pending={forgot.isPending}>
        Send reset link
      </Button>
    </form>
  );
}
