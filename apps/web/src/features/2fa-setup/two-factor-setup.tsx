import { totpCodeSchema } from '@auth/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { useState, type FormEvent } from 'react';
import { BackupCodeList } from '@/entities/backup-code';
import { CURRENT_USER_KEY } from '@/entities/user';
import { twoFactorService } from '@/services/two-factor';
import { Button, ErrorAlert, Field } from '@/shared/ui';

interface SetupProps {
  enabled: boolean;
  /** Resolves true once the password has been confirmed. */
  confirmPassword: () => Promise<boolean>;
}

export function TwoFactorSetup({ enabled, confirmPassword }: SetupProps) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const setup = useMutation({ mutationFn: twoFactorService.setup, gcTime: 0 });
  const confirm = useMutation({
    mutationFn: twoFactorService.confirm,
    gcTime: 0,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY }),
  });

  const start = async () => {
    if (await confirmPassword()) setup.mutate();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = totpCodeSchema.safeParse(code.trim());
    if (!parsed.success) return setFieldError(parsed.error.issues[0]?.message);
    setFieldError(undefined);
    confirm.mutate({ code: parsed.data });
  };
  const finish = () => {
    setup.reset();
    confirm.reset();
    setCode('');
  };

  if (confirm.data) return <BackupCodeList codes={confirm.data.backupCodes} onDone={finish} />;
  if (enabled) return null;
  if (!setup.data) {
    return (
      <div className="space-y-3">
        <ErrorAlert error={setup.error} />
        <Button pending={setup.isPending} onClick={start}>
          Enable two-factor authentication
        </Button>
      </div>
    );
  }
  return (
    <form noValidate className="space-y-4" onSubmit={submit}>
      <p className="text-sm">Scan the code with an authenticator app, or enter the key by hand.</p>
      <QRCodeSVG value={setup.data.otpauthUri} title="Authenticator QR code" size={180} />
      <p className="text-sm">
        Manual key: <code className="break-all">{setup.data.secret}</code>
      </p>
      <ErrorAlert error={confirm.error} />
      <Field
        label="Code from the app"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        error={fieldError}
      />
      <div className="flex gap-2">
        <Button type="submit" pending={confirm.isPending}>
          Confirm
        </Button>
        <Button variant="ghost" onClick={finish}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
