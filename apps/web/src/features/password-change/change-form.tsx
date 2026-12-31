import { type ChangePasswordInput, newPasswordSchema, passwordSchema } from '@auth/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { SESSIONS_KEY } from '@/entities/session';
import { passwordService } from '@/services/password';
import { authState, withAuthLock } from '@/shared/api';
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

function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    // The new token is stored before the lock is released.
    mutationFn: (input: ChangePasswordInput) =>
      withAuthLock(async () => {
        const tokens = await passwordService.change(input);
        authState.authenticated(tokens.accessToken);
      }),
    gcTime: 0,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
  });
}

export function ChangePasswordForm() {
  const change = useChangePassword();
  const { register, handleSubmit, formState, reset } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
  });
  const submit = handleSubmit(({ currentPassword, newPassword }) =>
    change.mutate({ currentPassword, newPassword }, { onSuccess: () => reset() }),
  );
  return (
    <form noValidate className="space-y-4" onSubmit={submit}>
      <ErrorAlert error={change.error} />
      {change.isSuccess && (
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
      <Button type="submit" pending={change.isPending}>
        Change password
      </Button>
    </form>
  );
}
