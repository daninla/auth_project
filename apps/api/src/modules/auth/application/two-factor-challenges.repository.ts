export interface Challenge {
  id: string;
  userId: string;
  credentialVersion: number;
  failedAttempts: number;
  expiresAt: Date;
  usedAt: Date | null;
}

export abstract class TwoFactorChallengesRepository {
  abstract create(data: {
    userId: string;
    tokenHash: Uint8Array<ArrayBuffer>;
    credentialVersion: number;
    expiresAt: Date;
    createdAt: Date;
  }): Promise<void>;
  abstract findByHash(hash: Uint8Array<ArrayBuffer>): Promise<Challenge | null>;
  abstract lock(id: string): Promise<Challenge | null>;
  abstract recordFailure(id: string): Promise<void>;
  abstract markUsed(id: string, now: Date): Promise<boolean>;
  abstract deleteExpiredBefore(cutoff: Date): Promise<void>;
}
