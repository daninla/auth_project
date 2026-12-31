import { useState } from 'react';
import { useAction } from '@/shared/lib';
import { twoFactorService } from '@/services/two-factor';
import { BackupCodeList } from '@/entities/backup-code';
import { Button, ErrorAlert } from '@/shared/ui';

export function RegenerateBackupCodes({
  confirmIdentity,
}: {
  confirmIdentity: () => Promise<boolean>;
}) {
  const regenerate = useAction();
  const [codes, setCodes] = useState<string[] | null>(null);
  if (codes) return <BackupCodeList codes={codes} onDone={() => setCodes(null)} />;
  return (
    <div className="space-y-2">
      <ErrorAlert error={regenerate.error} />
      <Button
        variant="outline"
        pending={regenerate.pending}
        onClick={async () => {
          if (!(await confirmIdentity())) return;
          await regenerate.run(async () => {
            setCodes((await twoFactorService.regenerateBackupCodes()).backupCodes);
          });
        }}
      >
        Generate new backup codes
      </Button>
    </div>
  );
}
