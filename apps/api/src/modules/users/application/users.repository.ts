import type { User } from '../domain/user.js';

export abstract class UsersRepository {
  abstract findById(id: string): Promise<User | null>;
  abstract findByEmail(email: string): Promise<User | null>;
  /** Throws EMAIL_TAKEN when the address is already registered. */
  abstract create(email: string, passwordHash: string): Promise<User>;
  /** Locks the user row until the surrounding transaction ends and returns its current state. */
  abstract lock(id: string): Promise<User | null>;
  /** Replaces the hash only if it is still `currentHash`; does not bump the credential version. */
  abstract rehash(id: string, currentHash: string, newHash: string): Promise<void>;
  /** Stores a new password and bumps the credential version. */
  abstract changePassword(id: string, passwordHash: string): Promise<void>;
  abstract saveSecondFactorBudget(
    id: string,
    failed: number,
    windowStartedAt: Date | null,
  ): Promise<void>;
}
