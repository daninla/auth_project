import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CURRENT_USER_KEY } from '@/entities/user';
import { twoFactorService } from '@/services/two-factor';
import { Button, ErrorAlert } from '@/shared/ui';

function useDisableTwoFactor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: twoFactorService.disable,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY }),
  });
}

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
