import { passwordSchema, totpCodeSchema } from '@auth/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toApiError } from '@/shared/api';
import { Alert, Button, ErrorAlert, Field } from '@/shared/ui';
import type { ReauthMethod } from './constants';
import { useReauthenticate } from './use-reauthenticate';

const SCHEMAS = {
  password: z.object({ value: passwordSchema }),
  totp: z.object({ value: totpCodeSchema }),
};

function ProofForm({
  method,
  reauth,
}: {
  method: ReauthMethod;
  reauth: ReturnType<typeof useReauthenticate>;
}) {
  const { register, handleSubmit, formState } = useForm<{ value: string }>({
    resolver: zodResolver(SCHEMAS[method]),
    defaultValues: { value: '' },
  });
  const isPassword = method === 'password';
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(({ value }) =>
        reauth.mutate(
          method === 'password' ? { method, password: value } : { method, code: value },
        ),
      )}
    >
      <Field
        label={isPassword ? 'Your password' : 'Authentication code'}
        type={isPassword ? 'password' : 'text'}
        autoComplete={isPassword ? 'current-password' : 'one-time-code'}
        inputMode={isPassword ? undefined : 'numeric'}
        autoFocus
        error={formState.errors.value?.message}
        {...register('value')}
      />
      <Button type="submit" className="w-full" pending={reauth.isPending}>
        Confirm
      </Button>
    </form>
  );
}

export function ReauthForm({
  methods,
  onConfirmed,
}: {
  methods: ReauthMethod[];
  onConfirmed: () => void;
}) {
  const [method, setMethod] = useState<ReauthMethod>(methods[0] ?? 'password');
  const reauth = useReauthenticate(onConfirmed);
  const wrongCode = reauth.error && toApiError(reauth.error).code === 'INVALID_CODE';
  return (
    <div className="space-y-4">
      <ErrorAlert error={reauth.error} />
      {wrongCode && (
        <Alert>A code works only once. If you just used it, wait for the next one.</Alert>
      )}
      <ProofForm key={method} method={method} reauth={reauth} />
      {methods.length > 1 && (
        <Button
          variant="ghost"
          className="w-full"
          onClick={() => {
            setMethod(method === 'password' ? 'totp' : 'password');
            reauth.reset();
          }}
        >
          {method === 'password' ? 'Use an authentication code' : 'Use your password'}
        </Button>
      )}
    </div>
  );
}
