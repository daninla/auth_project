import { Button, ErrorAlert } from '@/shared/ui';
import { useDisableTwoFactor } from './use-disable-two-factor';

export function DisableTwoFactorButton({
  confirmIdentity,
}: {
  confirmIdentity: () => Promise<boolean>;
}) {
  const disable = useDisableTwoFactor();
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
