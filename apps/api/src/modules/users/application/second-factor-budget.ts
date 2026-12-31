import { AppError } from '../../../common/app-error.js';
import type { Clock } from '../../../common/clock.js';
import type { User } from '../domain/user.js';
import type { UsersRepository } from './users.repository.js';

export const SECOND_FACTOR_MAX_FAILURES = 10;
export const SECOND_FACTOR_WINDOW_SECONDS = 15 * 60;

/** Persistent per-user limit on wrong codes. Callers must hold the user lock. */
export class SecondFactorBudget {
  constructor(
    private readonly users: UsersRepository,
    private readonly clock: Clock,
  ) {}

  assertAvailable(user: User): void {
    const remainingMs = this.remainingWindowMs(user);
    if (remainingMs > 0 && user.mfaFailedCount >= SECOND_FACTOR_MAX_FAILURES) {
      throw new AppError('RATE_LIMITED', { retryAfterSeconds: Math.ceil(remainingMs / 1000) });
    }
  }

  async recordFailure(user: User): Promise<void> {
    const fresh = this.remainingWindowMs(user) > 0;
    await this.users.saveSecondFactorBudget(
      user.id,
      fresh ? user.mfaFailedCount + 1 : 1,
      fresh ? user.mfaWindowStartedAt : this.clock.now(),
    );
  }

  async reset(user: User): Promise<void> {
    await this.users.saveSecondFactorBudget(user.id, 0, null);
  }

  private remainingWindowMs(user: User): number {
    if (!user.mfaWindowStartedAt) return 0;
    const end = user.mfaWindowStartedAt.getTime() + SECOND_FACTOR_WINDOW_SECONDS * 1000;
    return end - this.clock.now().getTime();
  }
}
