import { type LoginInput, loginSchema } from '@auth/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { authService } from '@/services/auth';
import { authState, withAuthLock } from '@/shared/api';
import { Button, ErrorAlert, Field } from '@/shared/ui';

function useLogin(onChallenge: (challengeToken: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => withAuthLock(() => authService.login(input)),
    gcTime: 0,
    onSuccess: (result) => {
      if (result.status === '2fa_required') return onChallenge(result.challengeToken);
      queryClient.clear();
      authState.authenticated(result.accessToken);
      authState.broadcast('signed-in');
    },
  });
}

export function LoginForm({ onChallenge }: { onChallenge: (challengeToken: string) => void }) {
  const login = useLogin(onChallenge);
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
