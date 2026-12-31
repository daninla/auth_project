export interface TwoFactorRecord {
  userId: string;
  encryptedSecret: string | null;
  pendingSecretEncrypted: string | null;
  pendingExpiresAt: Date | null;
  pendingSessionId: string | null;
  enabledAt: Date | null;
}

export abstract class TwoFactorRepository {
  abstract find(userId: string): Promise<TwoFactorRecord | null>;
  abstract lock(userId: string): Promise<TwoFactorRecord | null>;
  abstract savePending(
    userId: string,
    secret: string,
    expiresAt: Date,
    sessionId: string,
  ): Promise<void>;
  abstract clearPending(userId: string): Promise<void>;
  abstract enable(userId: string, secret: string, usedStep: number, now: Date): Promise<void>;
  abstract remove(userId: string): Promise<void>;
  /** True only if `step` is newer than every step consumed before. */
  abstract consumeStep(userId: string, step: number): Promise<boolean>;
  abstract replaceBackupCodes(
    userId: string,
    hashes: Uint8Array<ArrayBuffer>[],
    now: Date,
  ): Promise<void>;
  abstract consumeBackupCode(
    userId: string,
    hash: Uint8Array<ArrayBuffer>,
    now: Date,
  ): Promise<boolean>;
  abstract countUnusedBackupCodes(userId: string): Promise<number>;
}
