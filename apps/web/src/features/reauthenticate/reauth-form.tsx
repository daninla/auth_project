import type { ReauthenticateInput } from '@auth/contracts';
import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { authService } from '@/services/auth';
import { toApiError } from '@/shared/api';
import { Alert, Button, ErrorAlert, Field } from '@/shared/ui';
import type { ReauthMethod } from './constants';

export function ReauthForm({
  methods,
  onConfirmed,
}: {
  methods: ReauthMethod[];
  onConfirmed: () => void;
}) {
  const [method, setMethod] = useState<ReauthMethod>(methods[0] ?? 'password');
  const [value, setValue] = useState('');
  const reauth = useMutation({
    mutationFn: (input: ReauthenticateInput) => authService.reauthenticate(input),
    gcTime: 0,
    onSuccess: onConfirmed,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!value) return;
    reauth.mutate(method === 'password' ? { method, password: value } : { method, code: value });
  };
  const wrongCode = reauth.error && toApiError(reauth.error).code === 'INVALID_CODE';
  return (
    <form noValidate className="space-y-4" onSubmit={submit}>
      <ErrorAlert error={reauth.error} />
      {wrongCode && (
        <Alert>A code works only once. If you just used it, wait for the next one.</Alert>
      )}
      <Field
        label={method === 'password' ? 'Your password' : 'Authentication code'}
        type={method === 'password' ? 'password' : 'text'}
        autoComplete={method === 'password' ? 'current-password' : 'one-time-code'}
        inputMode={method === 'password' ? undefined : 'numeric'}
        autoFocus
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <Button type="submit" className="w-full" pending={reauth.isPending}>
        Confirm
      </Button>
      {methods.length > 1 && (
        <Button
          variant="ghost"
          className="w-full"
          onClick={() => {
            setMethod(method === 'password' ? 'totp' : 'password');
            setValue('');
            reauth.reset();
          }}
        >
          {method === 'password' ? 'Use an authentication code' : 'Use your password'}
        </Button>
      )}
    </form>
  );
}
