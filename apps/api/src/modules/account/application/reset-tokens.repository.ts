export interface ResetToken {
  id: string;
  userId: string;
  expiresAt: Date;
  usedAt: Date | null;
  invalidatedAt: Date | null;
}

export abstract class ResetTokensRepository {
  abstract create(data: {
    userId: string;
    tokenHash: Uint8Array<ArrayBuffer>;
    expiresAt: Date;
    createdAt: Date;
  }): Promise<void>;
  abstract findByHash(hash: Uint8Array<ArrayBuffer>): Promise<ResetToken | null>;
  abstract invalidateLive(userId: string, now: Date): Promise<void>;
  /** True only for the single caller that used a live, unexpired token. */
  abstract consume(id: string, now: Date): Promise<boolean>;
  abstract deleteExpiredBefore(cutoff: Date): Promise<void>;
}
