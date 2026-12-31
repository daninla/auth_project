import { confirmTwoFactorSchema, type ConfirmTwoFactorInput } from '@auth/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, type ReactNode } from 'react';
import { Button, Field, Alert, ErrorAlert } from '@/shared/ui';
import { CURRENT_USER_KEY } from '@/entities/user';
import { twoFactorService } from '@/services/two-factor';
import { BackupCodeList } from '@/entities/backup-code';
import { toApiError } from '@/shared/api';

interface SetupProps {
  enabled: boolean;
  /** Resolves true once the password has been confirmed. */
  confirmPassword: () => Promise<boolean>;
  /** Lets the page hide actions that would invalidate the codes on screen. */
  onCodesShown: (shown: boolean) => void;
  /** Management actions, shown once 2FA is on and the codes are saved. */
  children?: ReactNode;
}

function useTwoFactorSetup() {
  const queryClient = useQueryClient();
  const setup = useMutation({ mutationFn: twoFactorService.setup, gcTime: 0 });
  const confirm = useMutation({
    mutationFn: twoFactorService.confirm,
    gcTime: 0,
    // Not awaited: the codes are sent once and must not wait on another request.
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY }),
  });
  const reset = () => {
    setup.reset();
    confirm.reset();
  };
  return { setup, confirm, reset };
}

interface ConfirmFormProps {
  pending: boolean;
  onSubmit: (input: ConfirmTwoFactorInput) => void;
  onCancel: () => void;
}

function ConfirmForm({ pending, onSubmit, onCancel }: ConfirmFormProps) {
  const { register, handleSubmit, formState } = useForm<ConfirmTwoFactorInput>({
    resolver: zodResolver(confirmTwoFactorSchema),
    defaultValues: { code: '' },
  });
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit((values) => onSubmit(values))}>
      <Field
        label="Code from the app"
        inputMode="numeric"
        autoComplete="one-time-code"
        error={formState.errors.code?.message}
        {...register('code')}
      />
      <div className="flex gap-2">
        <Button type="submit" pending={pending}>
          Confirm
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function TwoFactorSetup({ enabled, confirmPassword, onCodesShown, children }: SetupProps) {
  const { setup, confirm, reset } = useTwoFactorSetup();

  const shown = Boolean(confirm.data);
  useEffect(() => onCodesShown(shown), [shown, onCodesShown]);

  if (confirm.data) return <BackupCodeList codes={confirm.data.backupCodes} onDone={reset} />;
  if (enabled) return children;
  if (!setup.data) {
    return (
      <div className="space-y-3">
        <ErrorAlert error={setup.error} />
        <Button
          pending={setup.isPending}
          onClick={async () => {
            if (await confirmPassword()) setup.mutate();
          }}
        >
          Enable two-factor authentication
        </Button>
      </div>
    );
  }
  const wrongCode = confirm.error && toApiError(confirm.error).code === 'INVALID_CODE';
  return (
    <div className="space-y-4">
      <p className="text-sm">Scan the code with an authenticator app, or enter the key by hand.</p>
      <QRCodeSVG value={setup.data.otpauthUri} title="Authenticator QR code" size={180} />
      <p className="text-sm">
        Manual key: <code className="break-all">{setup.data.secret}</code>
      </p>
      <ErrorAlert error={confirm.error} />
      {wrongCode && (
        <Alert>A code works only once. If you just used it, wait for the next one.</Alert>
      )}
      <ConfirmForm pending={confirm.isPending} onSubmit={confirm.mutate} onCancel={reset} />
    </div>
  );
}
