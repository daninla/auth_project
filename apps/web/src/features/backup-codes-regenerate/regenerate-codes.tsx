import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BackupCodeList } from '@/entities/backup-code';
import { CURRENT_USER_KEY } from '@/entities/user';
import { twoFactorService } from '@/services/two-factor';
import { Button, ErrorAlert } from '@/shared/ui';

export function RegenerateBackupCodes({
  confirmIdentity,
}: {
  confirmIdentity: () => Promise<boolean>;
}) {
  const queryClient = useQueryClient();
  const regenerate = useMutation({
    mutationFn: twoFactorService.regenerateBackupCodes,
    gcTime: 0,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY }),
  });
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
