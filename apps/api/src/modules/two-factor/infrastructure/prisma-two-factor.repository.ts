import type { Database } from '../../../platform/database/database.js';
import { TwoFactorRepository, type TwoFactorRecord } from '../application/two-factor.repository.js';

const NO_PENDING = { pendingSecretEncrypted: null, pendingExpiresAt: null, pendingSessionId: null };

export class PrismaTwoFactorRepository extends TwoFactorRepository {
  constructor(private readonly db: Database) {
    super();
  }

  find(userId: string): Promise<TwoFactorRecord | null> {
    return this.db.client.twoFactorAuth.findUnique({ where: { userId } });
  }

  async lock(userId: string): Promise<TwoFactorRecord | null> {
    await this.db.client
      .$queryRaw`SELECT 1 FROM two_factor_auth WHERE user_id = ${userId}::uuid FOR UPDATE`;
    return this.find(userId);
  }

  async savePending(
    userId: string,
    secret: string,
    expiresAt: Date,
    sessionId: string,
  ): Promise<void> {
    const pending = {
      pendingSecretEncrypted: secret,
      pendingExpiresAt: expiresAt,
      pendingSessionId: sessionId,
    };
    await this.db.client.twoFactorAuth.upsert({
      where: { userId },
      create: { userId, ...pending },
      update: pending,
    });
  }

  async clearPending(userId: string): Promise<void> {
    await this.db.client.twoFactorAuth.deleteMany({ where: { userId, enabledAt: null } });
  }

  async enable(userId: string, secret: string, usedStep: number, now: Date): Promise<void> {
    await this.db.client.twoFactorAuth.update({
      where: { userId },
      data: {
        encryptedSecret: secret,
        enabledAt: now,
        lastUsedTimeStep: BigInt(usedStep),
        ...NO_PENDING,
      },
    });
  }

  async remove(userId: string): Promise<void> {
    await this.db.client.backupCode.deleteMany({ where: { userId } });
    await this.db.client.twoFactorAuth.deleteMany({ where: { userId } });
  }

  async consumeStep(userId: string, step: number): Promise<boolean> {
    const value = BigInt(step);
    const { count } = await this.db.client.twoFactorAuth.updateMany({
      where: { userId, OR: [{ lastUsedTimeStep: null }, { lastUsedTimeStep: { lt: value } }] },
      data: { lastUsedTimeStep: value },
    });
    return count === 1;
  }

  async replaceBackupCodes(
    userId: string,
    hashes: Uint8Array<ArrayBuffer>[],
    now: Date,
  ): Promise<void> {
    await this.db.client.backupCode.deleteMany({ where: { userId } });
    await this.db.client.backupCode.createMany({
      data: hashes.map((codeHash) => ({ userId, codeHash, createdAt: now })),
    });
  }

  async consumeBackupCode(
    userId: string,
    codeHash: Uint8Array<ArrayBuffer>,
    now: Date,
  ): Promise<boolean> {
    const { count } = await this.db.client.backupCode.updateMany({
      where: { userId, codeHash, usedAt: null },
      data: { usedAt: now },
    });
    return count === 1;
  }

  countUnusedBackupCodes(userId: string): Promise<number> {
    return this.db.client.backupCode.count({ where: { userId, usedAt: null } });
  }
}
