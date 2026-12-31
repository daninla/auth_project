import { useAction } from '@/shared/lib';
import { authService } from '@/services/auth';
import { type VerifyTwoFactorInput, backupCodeSchema, totpCodeSchema } from '@auth/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toApiError } from '@/shared/api';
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
  pending,
  onSubmit,
}: {
  method: Method;
  pending: boolean;
  onSubmit: (code: string) => void;
}) {
  const { register, handleSubmit, formState } = useForm<{ code: string }>({
    resolver: zodResolver(SCHEMAS[method]),
    defaultValues: { code: '' },
  });
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit(({ code }) => onSubmit(code))}>
      <Field
        label={method === 'totp' ? 'Authentication code' : 'Backup code'}
        autoComplete="one-time-code"
        inputMode={method === 'totp' ? 'numeric' : 'text'}
        autoFocus
        error={formState.errors.code?.message}
        {...register('code')}
      />
      <Button type="submit" className="w-full" pending={pending}>
        Verify
      </Button>
    </form>
  );
}

export function VerifyTwoFactorForm({ challengeToken, onExpired }: VerifyFormProps) {
  const [method, setMethod] = useState<Method>('totp');
  const verify = useAction();
  const submit = (code: string) =>
    verify.run(async () => {
      try {
        await authService.verifyTwoFactor({ challengeToken, method, code });
      } catch (error) {
        const { code: errorCode, message } = toApiError(error);
        if (errorCode === 'CHALLENGE_INVALID') onExpired(message);
        throw error;
      }
    });
  const wrongCode = verify.error !== null && toApiError(verify.error).code === 'INVALID_CODE';

  return (
    <div className="space-y-4">
      <ErrorAlert error={verify.error} />
      {wrongCode && method === 'totp' && (
        <Alert>A code works only once. If you just used it, wait for the next one.</Alert>
      )}
      <CodeForm key={method} method={method} pending={verify.pending} onSubmit={submit} />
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
