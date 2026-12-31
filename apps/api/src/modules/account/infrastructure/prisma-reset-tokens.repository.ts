import type { Database } from '../../../platform/database/database.js';
import { ResetTokensRepository, type ResetToken } from '../application/reset-tokens.repository.js';

export class PrismaResetTokensRepository extends ResetTokensRepository {
  constructor(private readonly db: Database) {
    super();
  }

  async create(data: Parameters<ResetTokensRepository['create']>[0]): Promise<void> {
    await this.db.client.passwordResetToken.create({ data });
  }

  findByHash(tokenHash: Uint8Array<ArrayBuffer>): Promise<ResetToken | null> {
    return this.db.client.passwordResetToken.findUnique({ where: { tokenHash } });
  }

  async invalidateLive(userId: string, now: Date): Promise<void> {
    await this.db.client.passwordResetToken.updateMany({
      where: { userId, usedAt: null, invalidatedAt: null },
      data: { invalidatedAt: now },
    });
  }

  async consume(id: string, now: Date): Promise<boolean> {
    const { count } = await this.db.client.passwordResetToken.updateMany({
      where: { id, usedAt: null, invalidatedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    return count === 1;
  }

  async deleteExpiredBefore(cutoff: Date): Promise<void> {
    await this.db.client.passwordResetToken.deleteMany({ where: { expiresAt: { lt: cutoff } } });
  }
}
