import type { User } from '../domain/user.js';

export abstract class UsersRepository {
  abstract findById(id: string): Promise<User | null>;
  abstract findByEmail(email: string): Promise<User | null>;
  abstract create(email: string, passwordHash: string): Promise<User>;
  abstract lock(id: string): Promise<User | null>;
  abstract rehash(id: string, currentHash: string, newHash: string): Promise<void>;
  abstract changePassword(id: string, passwordHash: string): Promise<void>;
  abstract saveSecondFactorBudget(
    id: string,
    failed: number,
    windowStartedAt: Date | null,
  ): Promise<void>;
}
