import { QRCodeSVG } from 'qrcode.react';
import { useEffect, type ReactNode } from 'react';
import { BackupCodeList } from '@/entities/backup-code';
import { toApiError } from '@/shared/api';
import { Alert, Button, ErrorAlert } from '@/shared/ui';
import { ConfirmForm } from './confirm-form';
import { useTwoFactorSetup } from './use-two-factor-setup';

interface SetupProps {
  enabled: boolean;
  /** Resolves true once the password has been confirmed. */
  confirmPassword: () => Promise<boolean>;
  /** Lets the page hide actions that would invalidate the codes on screen. */
  onCodesShown: (shown: boolean) => void;
  /** Management actions, shown once 2FA is on and the codes are saved. */
  children?: ReactNode;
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
