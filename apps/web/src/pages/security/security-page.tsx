import { AUTH_METHOD } from '@auth/contracts';
import { userService } from '@/services/user';
import { useState } from 'react';
import { DisableTwoFactorButton } from '@/features/2fa-disable';
import { TwoFactorSetup } from '@/features/2fa-setup';
import { RegenerateBackupCodes } from '@/features/backup-codes-regenerate';
import { ChangePasswordForm } from '@/features/password-change';
import { useReauthPrompt } from '@/features/reauthenticate';
import { Badge, Card, ErrorAlert, Loading } from '@/shared/ui';

export function SecurityPage() {
  const [freshCodes, setFreshCodes] = useState(false);
  const user = userService.useMe();
  const { confirmIdentity, dialog } = useReauthPrompt();

  if (user.isPending) return <Loading />;
  if (!user.data) return <ErrorAlert error={user.error} />;
  const { twoFactorEnabled, backupCodesRemaining, email } = user.data;
  const confirmEither = () => confirmIdentity([AUTH_METHOD.PASSWORD, AUTH_METHOD.TOTP]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Security</h1>
      <p className="text-sm text-slate-500">Signed in as {email}</p>
      <Card title="Two-factor authentication">
        <div>
          <Badge tone={twoFactorEnabled ? 'success' : 'info'}>
            {twoFactorEnabled ? 'Enabled' : 'Disabled'}
          </Badge>
        </div>
        <TwoFactorSetup
          enabled={twoFactorEnabled}
          confirmPassword={() => confirmIdentity([AUTH_METHOD.PASSWORD])}
          onCodesShown={setFreshCodes}
        >
          <DisableTwoFactorButton confirmIdentity={confirmEither} />
        </TwoFactorSetup>
      </Card>
      {/* Held back while setup codes are on screen, so they cannot go stale. */}
      {twoFactorEnabled && !freshCodes && (
        <Card title="Backup codes" description={`${backupCodesRemaining} unused codes left`}>
          <RegenerateBackupCodes confirmIdentity={confirmEither} />
        </Card>
      )}
      <Card title="Change password" description="Changing it signs out your other devices.">
        <ChangePasswordForm />
      </Card>
      {dialog}
    </div>
  );
}
