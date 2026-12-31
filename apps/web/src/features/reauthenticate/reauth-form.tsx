import { useAction } from '@/shared/lib';
import { authService } from '@/services/auth';
import { useCallback, useState } from 'react';
import {
  AUTH_METHOD,
  type ReauthenticateInput,
  passwordSchema,
  totpCodeSchema,
} from '@auth/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Dialog, Alert, Button, ErrorAlert, Field } from '@/shared/ui';
import { toApiError } from '@/shared/api';
import type { ConfirmIdentity, ReauthMethod } from './constants';

const SCHEMAS = {
  [AUTH_METHOD.PASSWORD]: z.object({ value: passwordSchema }),
  [AUTH_METHOD.TOTP]: z.object({ value: totpCodeSchema }),
};

function ProofForm({
  method,
  pending,
  onSubmit,
}: {
  method: ReauthMethod;
  pending: boolean;
  onSubmit: (input: ReauthenticateInput) => void;
}) {
  const { register, handleSubmit, formState } = useForm<{ value: string }>({
    resolver: zodResolver(SCHEMAS[method]),
    defaultValues: { value: '' },
  });
  const isPassword = method === AUTH_METHOD.PASSWORD;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(({ value }) =>
        onSubmit(
          method === AUTH_METHOD.PASSWORD ? { method, password: value } : { method, code: value },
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
      <Button type="submit" className="w-full" pending={pending}>
        Confirm
      </Button>
    </form>
  );
}

interface Pending {
  methods: ReauthMethod[];
  resolve: (confirmed: boolean) => void;
}

/** Lets a page ask for identity confirmation before handing control back to an action. */
export function useReauthPrompt() {
  const [pending, setPending] = useState<Pending | null>(null);
  const confirmIdentity: ConfirmIdentity = useCallback(
    (methods) => new Promise((resolve) => setPending({ methods, resolve })),
    [],
  );
  const finish = (confirmed: boolean) => {
    pending?.resolve(confirmed);
    setPending(null);
  };
  const dialog = (
    <Dialog
      open={pending !== null}
      onClose={() => finish(false)}
      title="Confirm it is you"
      description="This protects sensitive changes to your account."
    >
      {pending && <ReauthForm methods={pending.methods} onConfirmed={() => finish(true)} />}
    </Dialog>
  );
  return { confirmIdentity, dialog };
}

export function ReauthForm({
  methods,
  onConfirmed,
}: {
  methods: ReauthMethod[];
  onConfirmed: () => void;
}) {
  const [method, setMethod] = useState<ReauthMethod>(methods[0] ?? AUTH_METHOD.PASSWORD);
  const reauth = useAction();
  const submit = (input: ReauthenticateInput) =>
    reauth.run(async () => {
      await authService.reauthenticate(input);
      onConfirmed();
    });
  const wrongCode = reauth.error !== null && toApiError(reauth.error).code === 'INVALID_CODE';
  return (
    <div className="space-y-4">
      <ErrorAlert error={reauth.error} />
      {wrongCode && (
        <Alert>A code works only once. If you just used it, wait for the next one.</Alert>
      )}
      <ProofForm key={method} method={method} pending={reauth.pending} onSubmit={submit} />
      {methods.length > 1 && (
        <Button
          variant="ghost"
          className="w-full"
          onClick={() => {
            setMethod(method === AUTH_METHOD.PASSWORD ? AUTH_METHOD.TOTP : AUTH_METHOD.PASSWORD);
            reauth.reset();
          }}
        >
          {method === AUTH_METHOD.PASSWORD ? 'Use an authentication code' : 'Use your password'}
        </Button>
      )}
    </div>
  );
}
