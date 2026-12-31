import type { PasswordHasher, SecurityLog } from '../../../common/security/ports.js';
import type { ChangePasswordInput, ResetPasswordInput } from '@auth/contracts';
import { AppError } from '../../../common/app-error.js';
import type { Clock } from '../../../common/clock.js';
import type { AuthContext } from '../../../common/request-context.js';
import type { UnitOfWork } from '../../../common/unit-of-work.js';
import { generateOpaqueToken, sha256 } from '../../../common/security/opaque-token.js';
import { assertAcceptablePassword } from '../../../common/security/password-policy.js';
import type { IssuedSession, SessionsService } from '../../sessions/index.js';
import type { TwoFactorService } from '../../two-factor/index.js';
import type { UsersRepository } from '../../users/index.js';
import type { ResetDelivery } from './reset-delivery.js';
import type { ResetTokensRepository } from './reset-tokens.repository.js';

const RESET_RETENTION_MS = 7 * 86_400_000;

export class PasswordService {
  constructor(
    private readonly users: UsersRepository,
    private readonly sessions: SessionsService,
    private readonly twoFactor: TwoFactorService,
    private readonly resetTokens: ResetTokensRepository,
    private readonly delivery: ResetDelivery,
    private readonly hasher: PasswordHasher,
    private readonly unitOfWork: UnitOfWork,
    private readonly clock: Clock,
    private readonly log: SecurityLog,
    private readonly settings: {
      resetTtlSeconds: number;
      webOrigin: string;
      onDeliveryError: () => void;
    },
  ) {}

  async change(auth: AuthContext, input: ChangePasswordInput): Promise<IssuedSession> {
    const user = await this.users.findById(auth.userId);
    const invalid = new AppError('INVALID_CREDENTIALS', {
      confirmation: true,
      message: 'Incorrect password',
    });
    if (!user || !(await this.hasher.verify(user.passwordHash, input.currentPassword))) {
      this.log.record('password_change_failed', { userId: auth.userId, sessionId: auth.sessionId });
      throw invalid;
    }
    if (input.newPassword === input.currentPassword) throw new AppError('PASSWORD_UNCHANGED');
    assertAcceptablePassword(input.newPassword, user.email, 'newPassword');
    const hash = await this.hasher.hash(input.newPassword);

    const issued = await this.unitOfWork.run(async () => {
      const locked = await this.users.lock(user.id);
      if (locked?.credentialVersion !== user.credentialVersion) throw invalid;
      const session = await this.sessions.lockCurrent(auth);
      await this.users.changePassword(user.id, hash);
      await this.resetTokens.invalidateLive(user.id, this.clock.now());
      await this.sessions.revokeOthers(auth, 'PASSWORD_CHANGE');
      await this.sessions.clearReauth(user.id);
      await this.twoFactor.clearPending(user.id);
      return this.sessions.rotateCurrent(session);
    });
    this.log.record('password_changed', { userId: user.id, sessionId: auth.sessionId });
    return issued;
  }

  /** Resolves the same way whether or not the account exists. */
  async requestReset(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user) return;
    const token = generateOpaqueToken();
    await this.unitOfWork.run(async () => {
      await this.users.lock(user.id);
      const now = this.clock.now();
      await this.resetTokens.invalidateLive(user.id, now);
      await this.resetTokens.create({
        userId: user.id,
        tokenHash: sha256(token),
        createdAt: now,
        expiresAt: new Date(now.getTime() + this.settings.resetTtlSeconds * 1000),
      });
    });
    this.log.record('password_reset_requested', { userId: user.id });
    try {
      // The token travels in the fragment so it never reaches server or proxy logs.
      await this.delivery.deliver(
        user.email,
        `${this.settings.webOrigin}/reset-password#token=${token}`,
      );
    } catch {
      this.settings.onDeliveryError();
    }
  }

  async reset({ token, newPassword }: ResetPasswordInput): Promise<void> {
    const found = await this.resetTokens.findByHash(sha256(token));
    if (!found || found.usedAt || found.invalidatedAt || found.expiresAt <= this.clock.now()) {
      throw new AppError('RESET_TOKEN_INVALID');
    }
    const user = await this.users.findById(found.userId);
    if (!user) throw new AppError('RESET_TOKEN_INVALID');
    assertAcceptablePassword(newPassword, user.email, 'newPassword');
    const hash = await this.hasher.hash(newPassword);

    await this.unitOfWork.run(async () => {
      await this.users.lock(user.id);
      const now = this.clock.now();
      if (!(await this.resetTokens.consume(found.id, now)))
        throw new AppError('RESET_TOKEN_INVALID');
      await this.users.changePassword(user.id, hash);
      await this.resetTokens.invalidateLive(user.id, now);
      await this.sessions.revokeAll(user.id, 'PASSWORD_RESET');
      await this.twoFactor.clearPending(user.id);
    });
    this.log.record('password_reset', { userId: user.id });
  }

  async cleanup(now: Date): Promise<void> {
    await this.resetTokens.deleteExpiredBefore(new Date(now.getTime() - RESET_RETENTION_MS));
  }
}
