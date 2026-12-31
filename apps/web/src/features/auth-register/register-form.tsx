import {
  type RegisterInput,
  emailSchema,
  newPasswordSchema,
  PASSWORD_MIN_LENGTH,
} from '@auth/contracts';
import { useMutation } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { authService } from '@/services/auth';
import { Button, ErrorAlert, Field } from '@/shared/ui';

const formSchema = z
  .object({ email: emailSchema, password: newPasswordSchema, confirmation: z.string() })
  .refine((values) => values.password === values.confirmation, {
    path: ['confirmation'],
    message: 'Passwords do not match',
  });
type FormValues = z.infer<typeof formSchema>;

const useRegister = (onRegistered: () => void) =>
  useMutation({
    mutationFn: (input: RegisterInput) => authService.register(input),
    gcTime: 0,
    onSuccess: onRegistered,
  });

export function RegisterForm({ onRegistered }: { onRegistered: () => void }) {
  const registration = useRegister(onRegistered);
  const { register, handleSubmit, formState } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
  });
  const { errors } = formState;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(({ email, password }) => registration.mutate({ email, password }))}
    >
      <ErrorAlert error={registration.error} />
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register('email')}
      />
      <Field
        label={`Password (at least ${PASSWORD_MIN_LENGTH} characters)`}
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        {...register('password')}
      />
      <Field
        label="Repeat password"
        type="password"
        autoComplete="new-password"
        error={errors.confirmation?.message}
        {...register('confirmation')}
      />
      <Button type="submit" className="w-full" pending={registration.isPending}>
        Create account
      </Button>
    </form>
  );
}
