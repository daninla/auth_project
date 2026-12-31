import { useAction } from '@/shared/lib';
import { twoFactorService } from '@/services/two-factor';
import { Button, ErrorAlert } from '@/shared/ui';

export function DisableTwoFactorButton({
  confirmIdentity,
}: {
  confirmIdentity: () => Promise<boolean>;
}) {
  const disable = useAction();
  return (
    <div className="space-y-2">
      <ErrorAlert error={disable.error} />
      <Button
        variant="destructive"
        pending={disable.pending}
        onClick={async () => {
          if (await confirmIdentity()) await disable.run(() => twoFactorService.disable());
        }}
      >
        Disable two-factor authentication
      </Button>
    </div>
  );
}
