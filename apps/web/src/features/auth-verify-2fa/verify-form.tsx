import { backupCodeSchema, totpCodeSchema, type VerifyTwoFactorInput } from '@auth/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { authService } from '@/services/auth';
import { authState, toApiError, withAuthLock } from '@/shared/api';
import { Button, ErrorAlert, Field } from '@/shared/ui';

interface VerifyFormProps {
  challengeToken: string;
  /** Called when the challenge can no longer be used. */
  onExpired: (message: string) => void;
}

export function VerifyTwoFactorForm({ challengeToken, onExpired }: VerifyFormProps) {
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<VerifyTwoFactorInput['method']>('totp');
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const verify = useMutation({
    mutationFn: (input: VerifyTwoFactorInput) =>
      withAuthLock(() => authService.verifyTwoFactor(input)),
    gcTime: 0,
    onSuccess: ({ accessToken }) => {
      queryClient.clear();
      authState.authenticated(accessToken);
      authState.broadcast('signed-in');
    },
    onError: (error) => {
      const { code: errorCode, message } = toApiError(error);
      if (errorCode === 'CHALLENGE_INVALID') onExpired(message);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const schema = method === 'totp' ? totpCodeSchema : backupCodeSchema;
    const parsed = schema.safeParse(code);
    if (!parsed.success) return setFieldError(parsed.error.issues[0]?.message);
    setFieldError(undefined);
    verify.mutate({ challengeToken, method, code: parsed.data });
  };

  const toggle = () => {
    setMethod(method === 'totp' ? 'backup_code' : 'totp');
    setCode('');
    setFieldError(undefined);
    verify.reset();
  };

  return (
    <form noValidate className="space-y-4" onSubmit={submit}>
      <ErrorAlert error={verify.error} />
      <Field
        label={method === 'totp' ? 'Authentication code' : 'Backup code'}
        autoComplete="one-time-code"
        inputMode={method === 'totp' ? 'numeric' : 'text'}
        autoFocus
        value={code}
        onChange={(event) => setCode(event.target.value)}
        error={fieldError}
      />
      <Button type="submit" className="w-full" pending={verify.isPending}>
        Verify
      </Button>
      <Button variant="ghost" className="w-full" onClick={toggle}>
        {method === 'totp' ? 'Use a backup code' : 'Use the authenticator app'}
      </Button>
    </form>
  );
}
