import { type VerifyTwoFactorInput, backupCodeSchema, totpCodeSchema } from '@auth/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { authService } from '@/services/auth';
import { authState, toApiError, withAuthLock } from '@/shared/api';
import { Alert, Button, ErrorAlert, Field } from '@/shared/ui';

type Method = VerifyTwoFactorInput['method'];

interface VerifyFormProps {
  challengeToken: string;
  /** Called when the challenge can no longer be used. */
  onExpired: (message: string) => void;
}

const SCHEMAS = {
  totp: z.object({ code: totpCodeSchema }),
  backup_code: z.object({ code: backupCodeSchema }),
};

/** Remounted per method, so each has its own schema and empty value. */
function CodeForm({
  method,
  verify,
  challengeToken,
}: {
  method: Method;
  verify: ReturnType<typeof useVerifyTwoFactor>;
  challengeToken: string;
}) {
  const { register, handleSubmit, formState } = useForm<{ code: string }>({
    resolver: zodResolver(SCHEMAS[method]),
    defaultValues: { code: '' },
  });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(({ code }) => verify.mutate({ challengeToken, method, code }))}
    >
      <Field
        label={method === 'totp' ? 'Authentication code' : 'Backup code'}
        autoComplete="one-time-code"
        inputMode={method === 'totp' ? 'numeric' : 'text'}
        autoFocus
        error={formState.errors.code?.message}
        {...register('code')}
      />
      <Button type="submit" className="w-full" pending={verify.isPending}>
        Verify
      </Button>
    </form>
  );
}

function useVerifyTwoFactor(onExpired: (message: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: VerifyTwoFactorInput) =>
      withAuthLock(() => authService.verifyTwoFactor(input)),
    gcTime: 0,
    onSuccess: ({ accessToken }) => {
      queryClient.clear();
      authState.authenticated(accessToken);
      authState.broadcast('signed-in');
    },
    onError: (error) => {
      const { code, message } = toApiError(error);
      if (code === 'CHALLENGE_INVALID') onExpired(message);
    },
  });
}

export function VerifyTwoFactorForm({ challengeToken, onExpired }: VerifyFormProps) {
  const [method, setMethod] = useState<Method>('totp');
  const verify = useVerifyTwoFactor(onExpired);
  const wrongCode = verify.error && toApiError(verify.error).code === 'INVALID_CODE';

  return (
    <div className="space-y-4">
      <ErrorAlert error={verify.error} />
      {wrongCode && method === 'totp' && (
        <Alert>A code works only once. If you just used it, wait for the next one.</Alert>
      )}
      <CodeForm key={method} method={method} verify={verify} challengeToken={challengeToken} />
      <Button
        variant="ghost"
        className="w-full"
        onClick={() => {
          setMethod(method === 'totp' ? 'backup_code' : 'totp');
          verify.reset();
        }}
      >
        {method === 'totp' ? 'Use a backup code' : 'Use the authenticator app'}
      </Button>
    </div>
  );
}
