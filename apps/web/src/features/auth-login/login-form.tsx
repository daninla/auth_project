import { authService } from '@/services/auth';
import { type LoginInput, loginSchema } from '@auth/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button, ErrorAlert, Field } from '@/shared/ui';

export function LoginForm({ onChallenge }: { onChallenge: (challengeToken: string) => void }) {
  const login = authService.useLogin(onChallenge);
  const { register, handleSubmit, formState } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((values) => login.mutate(values))}
    >
      <ErrorAlert error={login.error} />
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        error={formState.errors.email?.message}
        {...register('email')}
      />
      <Field
        label="Password"
        type="password"
        autoComplete="current-password"
        error={formState.errors.password?.message}
        {...register('password')}
      />
      <Button type="submit" className="w-full" pending={login.isPending}>
        Sign in
      </Button>
    </form>
  );
}
