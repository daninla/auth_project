import { twoFactorService } from '@/services/two-factor';
import { Button, ErrorAlert } from '@/shared/ui';

export function DisableTwoFactorButton({
  confirmIdentity,
}: {
  confirmIdentity: () => Promise<boolean>;
}) {
  const disable = twoFactorService.useDisable();
  return (
    <div className="space-y-2">
      <ErrorAlert error={disable.error} />
      <Button
        variant="destructive"
        pending={disable.isPending}
        onClick={async () => {
          if (await confirmIdentity()) disable.mutate();
        }}
      >
        Disable two-factor authentication
      </Button>
    </div>
  );
}
