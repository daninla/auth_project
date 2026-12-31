import { useAction } from '@/shared/lib';
import { authService } from '@/services/auth';
import { type LoginInput, loginSchema } from '@auth/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button, ErrorAlert, Field } from '@/shared/ui';

export function LoginForm({ onChallenge }: { onChallenge: (challengeToken: string) => void }) {
  const login = useAction();
  const { register, handleSubmit, formState } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit((values) =>
        login.run(async () => {
          const result = await authService.login(values);
          if (result.status === '2fa_required') onChallenge(result.challengeToken);
        }),
      )}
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
      <Button type="submit" className="w-full" pending={login.pending}>
        Sign in
      </Button>
    </form>
  );
}
