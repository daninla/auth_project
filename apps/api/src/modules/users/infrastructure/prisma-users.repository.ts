import { AppError } from '../../../common/app-error.js';
import { isUniqueViolation, type Database } from '../../../platform/database/database.js';
import { UsersRepository } from '../application/users.repository.js';
import type { User } from '../domain/user.js';

export class PrismaUsersRepository extends UsersRepository {
  constructor(private readonly db: Database) {
    super();
  }

  findById(id: string): Promise<User | null> {
    return this.db.client.user.findUnique({ where: { id } });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.db.client.user.findUnique({ where: { email } });
  }

  async create(email: string, passwordHash: string): Promise<User> {
    try {
      return await this.db.client.user.create({ data: { email, passwordHash } });
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError('EMAIL_TAKEN');
      throw error;
    }
  }

  async lock(id: string): Promise<User | null> {
    await this.db.client.$queryRaw`SELECT 1 FROM users WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
    return this.findById(id);
  }

  async rehash(id: string, currentHash: string, newHash: string): Promise<void> {
    await this.db.client.user.updateMany({
      where: { id, passwordHash: currentHash },
      data: { passwordHash: newHash },
    });
  }

  async changePassword(id: string, passwordHash: string): Promise<void> {
    await this.db.client.user.update({
      where: { id },
      data: { passwordHash, credentialVersion: { increment: 1 } },
    });
  }

  async saveSecondFactorBudget(
    id: string,
    failed: number,
    windowStartedAt: Date | null,
  ): Promise<void> {
    await this.db.client.user.update({
      where: { id },
      data: { mfaFailedCount: failed, mfaWindowStartedAt: windowStartedAt },
    });
  }
}
