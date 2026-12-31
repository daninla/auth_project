import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CURRENT_USER_KEY } from '@/entities/user';
import { twoFactorService } from '@/services/two-factor';
import { BackupCodeList } from '@/entities/backup-code';
import { Button, ErrorAlert } from '@/shared/ui';

function useRegenerateBackupCodes() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: twoFactorService.regenerateBackupCodes,
    gcTime: 0,
    // Not awaited: the codes are sent once and must not wait on another request.
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY }),
  });
}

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
