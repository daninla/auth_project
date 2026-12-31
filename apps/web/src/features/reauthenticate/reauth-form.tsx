import { useCallback, useState } from 'react';
import { type ReauthenticateInput, passwordSchema, totpCodeSchema } from '@auth/contracts';
import { useMutation } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Dialog, Alert, Button, ErrorAlert, Field } from '@/shared/ui';
import { authService } from '@/services/auth';
import { toApiError } from '@/shared/api';
import type { ConfirmIdentity, ReauthMethod } from './constants';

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

const useReauthenticate = (onConfirmed: () => void) =>
  useMutation({
    mutationFn: (input: ReauthenticateInput) => authService.reauthenticate(input),
    gcTime: 0,
    onSuccess: onConfirmed,
  });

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
