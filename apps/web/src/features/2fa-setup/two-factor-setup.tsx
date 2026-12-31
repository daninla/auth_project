import { useAction } from '@/shared/lib';
import { twoFactorService } from '@/services/two-factor';
import {
  confirmTwoFactorSchema,
  type ConfirmTwoFactorInput,
  type TwoFactorSetupResponse,
} from '@auth/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState, type ReactNode } from 'react';
import { Button, Field, Alert, ErrorAlert } from '@/shared/ui';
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
  const setup = useAction();
  const confirm = useAction();
  const [secret, setSecret] = useState<TwoFactorSetupResponse | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const reset = () => {
    setup.reset();
    confirm.reset();
    setSecret(null);
    setCodes(null);
  };

  const shown = codes !== null;
  useEffect(() => onCodesShown(shown), [shown, onCodesShown]);

  if (codes) return <BackupCodeList codes={codes} onDone={reset} />;
  if (enabled) return children;
  if (!secret) {
    return (
      <div className="space-y-3">
        <ErrorAlert error={setup.error} />
        <Button
          pending={setup.pending}
          onClick={async () => {
            if (!(await confirmPassword())) return;
            await setup.run(async () => setSecret(await twoFactorService.setup()));
          }}
        >
          Enable two-factor authentication
        </Button>
      </div>
    );
  }
  const wrongCode = confirm.error !== null && toApiError(confirm.error).code === 'INVALID_CODE';
  return (
    <div className="space-y-4">
      <p className="text-sm">Scan the code with an authenticator app, or enter the key by hand.</p>
      <QRCodeSVG value={secret.otpauthUri} title="Authenticator QR code" size={180} />
      <p className="text-sm">
        Manual key: <code className="break-all">{secret.secret}</code>
      </p>
      <ErrorAlert error={confirm.error} />
      {wrongCode && (
        <Alert>A code works only once. If you just used it, wait for the next one.</Alert>
      )}
      <ConfirmForm
        pending={confirm.pending}
        onSubmit={(input) =>
          confirm.run(async () => setCodes((await twoFactorService.confirm(input)).backupCodes))
        }
        onCancel={reset}
      />
    </div>
  );
}
