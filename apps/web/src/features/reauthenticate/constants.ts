export type ReauthMethod = 'password' | 'totp';
export type ConfirmIdentity = (methods: ReauthMethod[]) => Promise<boolean>;
