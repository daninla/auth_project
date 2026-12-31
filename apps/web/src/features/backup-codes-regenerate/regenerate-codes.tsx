import { BackupCodeList } from '@/entities/backup-code';
import { Button, ErrorAlert } from '@/shared/ui';
import { useRegenerateBackupCodes } from './use-regenerate-backup-codes';

export function RegenerateBackupCodes({
  confirmIdentity,
}: {
  confirmIdentity: () => Promise<boolean>;
}) {
  const regenerate = useRegenerateBackupCodes();
  if (regenerate.data)
    return <BackupCodeList codes={regenerate.data.backupCodes} onDone={regenerate.reset} />;
  return (
    <div className="space-y-2">
      <ErrorAlert error={regenerate.error} />
      <Button
        variant="outline"
        pending={regenerate.isPending}
        onClick={async () => {
          if (await confirmIdentity()) regenerate.mutate();
        }}
      >
        Generate new backup codes
      </Button>
    </div>
  );
}
