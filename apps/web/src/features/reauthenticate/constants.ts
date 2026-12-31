import type { AUTH_METHOD } from '@auth/contracts';

export type ReauthMethod = typeof AUTH_METHOD.PASSWORD | typeof AUTH_METHOD.TOTP;
export type ConfirmIdentity = (methods: ReauthMethod[]) => Promise<boolean>;
