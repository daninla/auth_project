import { newPasswordSchema } from '@auth/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert, Button, ErrorAlert, Field } from '@/shared/ui';
import { useResetPassword } from './use-reset-password';

const formSchema = z
  .object({ newPassword: newPasswordSchema, confirmation: z.string() })
  .refine((values) => values.newPassword === values.confirmation, {
    path: ['confirmation'],
    message: 'Passwords do not match',
  });
type FormValues = z.infer<typeof formSchema>;

export function ResetPasswordForm({ token }: { token: string }) {
  const reset = useResetPassword(token);
  const { register, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
  });
  if (reset.isSuccess)
    return <Alert tone="success">Password changed. Sign in with the new password.</Alert>;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((values) => reset.mutate(values))}
    >
      <ErrorAlert error={reset.error} />
      <Field
        label="New password"
        type="password"
        autoComplete="new-password"
        error={formState.errors.newPassword?.message}
        {...register('newPassword')}
      />
      <Field
        label="Repeat new password"
        type="password"
        autoComplete="new-password"
        error={formState.errors.confirmation?.message}
        {...register('confirmation')}
      />
      <Button type="submit" className="w-full" pending={reset.isPending}>
        Set new password
      </Button>
    </form>
  );
}
