import { useAction } from '@/shared/lib';
import { passwordService } from '@/services/password';
import { newPasswordSchema, passwordSchema } from '@auth/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert, Button, ErrorAlert, Field } from '@/shared/ui';

const formSchema = z
  .object({
    currentPassword: passwordSchema,
    newPassword: newPasswordSchema,
    confirmation: z.string(),
  })
  .refine((values) => values.newPassword === values.confirmation, {
    path: ['confirmation'],
    message: 'Passwords do not match',
  });
type FormValues = z.infer<typeof formSchema>;

export function ChangePasswordForm() {
  const change = useAction();
  const { register, handleSubmit, formState, reset } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
  });
  const submit = handleSubmit(({ currentPassword, newPassword }) =>
    change.run(async () => {
      await passwordService.change({ currentPassword, newPassword });
      reset();
    }),
  );
  return (
    <form noValidate className="space-y-4" onSubmit={submit}>
      <ErrorAlert error={change.error} />
      {change.succeeded && (
        <Alert tone="success">Password changed. Other devices were signed out.</Alert>
      )}
      <Field
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={formState.errors.currentPassword?.message}
        {...register('currentPassword')}
      />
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
      <Button type="submit" pending={change.pending}>
        Change password
      </Button>
    </form>
  );
}
