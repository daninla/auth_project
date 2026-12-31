import { useCallback, useState } from 'react';
import { Dialog } from '@/shared/ui';
import type { ConfirmIdentity, ReauthMethod } from './constants';
import { ReauthForm } from './reauth-form';

interface Pending {
  methods: ReauthMethod[];
  resolve: (confirmed: boolean) => void;
}

/** Lets a page ask for identity confirmation before handing control back to an action. */
export function useReauthPrompt() {
  const [pending, setPending] = useState<Pending | null>(null);
  const confirmIdentity: ConfirmIdentity = useCallback(
    (methods) => new Promise((resolve) => setPending({ methods, resolve })),
    [],
  );
  const finish = (confirmed: boolean) => {
    pending?.resolve(confirmed);
    setPending(null);
  };
  const dialog = (
    <Dialog
      open={pending !== null}
      onClose={() => finish(false)}
      title="Confirm it is you"
      description="This protects sensitive changes to your account."
    >
      {pending && <ReauthForm methods={pending.methods} onConfirmed={() => finish(true)} />}
    </Dialog>
  );
  return { confirmIdentity, dialog };
}
