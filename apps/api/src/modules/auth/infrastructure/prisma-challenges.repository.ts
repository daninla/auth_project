import type { Database } from '../../../platform/database/database.js';
import { ChallengesRepository, type Challenge } from '../application/challenges.repository.js';

export class PrismaChallengesRepository extends ChallengesRepository {
  constructor(private readonly db: Database) {
    super();
  }

  async create(data: Parameters<ChallengesRepository['create']>[0]): Promise<void> {
    await this.db.client.loginChallenge.create({ data });
  }

  findByHash(tokenHash: Uint8Array<ArrayBuffer>): Promise<Challenge | null> {
    return this.db.client.loginChallenge.findUnique({ where: { tokenHash } });
  }

  async lock(id: string): Promise<Challenge | null> {
    await this.db.client
      .$queryRaw`SELECT 1 FROM login_challenges WHERE id = ${id}::uuid FOR UPDATE`;
    return this.db.client.loginChallenge.findUnique({ where: { id } });
  }

  async recordFailure(id: string): Promise<void> {
    await this.db.client.loginChallenge.update({
      where: { id },
      data: { failedAttempts: { increment: 1 } },
    });
  }

  async markUsed(id: string, now: Date): Promise<boolean> {
    const { count } = await this.db.client.loginChallenge.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: now },
    });
    return count === 1;
  }

  async deleteExpiredBefore(cutoff: Date): Promise<void> {
    await this.db.client.loginChallenge.deleteMany({ where: { expiresAt: { lt: cutoff } } });
  }
}
