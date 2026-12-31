import type { SecretCipher, SecurityLog } from '../../../common/security/ports.js';
import {
  AUTH_METHOD,
  type BackupCodesResponse,
  type TwoFactorSetupResponse,
} from '@auth/contracts';
import { AppError } from '../../../common/app-error.js';
import type { Clock } from '../../../common/clock.js';
import type { AuthContext } from '../../../common/request-context.js';
import type { UnitOfWork } from '../../../common/unit-of-work.js';
import { generateBackupCode, sha256 } from '../../../common/security/opaque-token.js';
import { generateTotpSecret, matchTotpStep, otpauthUri } from '../../../common/security/totp.js';
import type { SessionsService } from '../../sessions/index.js';
import type { SecondFactorBudget, User, UsersRepository } from '../../users/index.js';
import type { TwoFactorRepository } from './two-factor.repository.js';

const BACKUP_CODE_COUNT = 10;
const aad = (userId: string) => `${userId}:totp-secret`;

export type SecondFactor = {
  method: typeof AUTH_METHOD.TOTP | typeof AUTH_METHOD.BACKUP_CODE;
  code: string;
};

export class TwoFactorService {
  constructor(
    private readonly repository: TwoFactorRepository,
    private readonly users: UsersRepository,
    private readonly sessions: SessionsService,
    private readonly budget: SecondFactorBudget,
    private readonly unitOfWork: UnitOfWork,
    private readonly cipher: SecretCipher,
    private readonly clock: Clock,
    private readonly log: SecurityLog,
    private readonly settings: { issuer: string; setupTtlSeconds: number },
  ) {}

  async isEnabled(userId: string): Promise<boolean> {
    return Boolean((await this.repository.find(userId))?.enabledAt);
  }

  async status(userId: string): Promise<{ enabled: boolean; backupCodesRemaining: number }> {
    const enabled = await this.isEnabled(userId);
    return {
      enabled,
      backupCodesRemaining: enabled ? await this.repository.countUnusedBackupCodes(userId) : 0,
    };
  }

  clearPending(userId: string): Promise<void> {
    return this.repository.clearPending(userId);
  }

  /** Consumes a TOTP step or backup code. Callers hold the user lock and have checked the budget. */
  async consumeFactor(userId: string, factor: SecondFactor): Promise<boolean> {
    const record = await this.repository.lock(userId);
    if (!record?.enabledAt || !record.encryptedSecret) return false;
    if (factor.method === AUTH_METHOD.BACKUP_CODE) {
      return this.repository.consumeBackupCode(userId, sha256(factor.code), this.clock.now());
    }
    const secret = this.cipher.decrypt(record.encryptedSecret, aad(userId));
    const step = matchTotpStep(secret, factor.code, this.clock.now());
    return step !== null && this.repository.consumeStep(userId, step);
  }

  async setup(auth: AuthContext): Promise<TwoFactorSetupResponse> {
    return this.unitOfWork.run(async () => {
      const user = await this.lockUser(auth.userId);
      const session = await this.sessions.lockCurrent(auth);
      if ((await this.repository.lock(user.id))?.enabledAt)
        throw new AppError('TWO_FACTOR_ALREADY_ENABLED');
      await this.sessions.consumeReauth(session, ['PASSWORD']);

      const secret = generateTotpSecret();
      const expiresAt = new Date(this.clock.now().getTime() + this.settings.setupTtlSeconds * 1000);
      await this.repository.savePending(
        user.id,
        this.cipher.encrypt(secret, aad(user.id)),
        expiresAt,
        session.id,
      );
      return {
        secret,
        otpauthUri: otpauthUri(secret, user.email, this.settings.issuer),
        expiresAt: expiresAt.toISOString(),
      };
    });
  }

  async confirm(auth: AuthContext, code: string): Promise<BackupCodesResponse> {
    const backupCodes = await this.unitOfWork.run(async () => {
      const user = await this.lockUser(auth.userId);
      const record = await this.repository.lock(user.id);
      const session = await this.sessions.lockCurrent(auth);
      if (record?.enabledAt) throw new AppError('TWO_FACTOR_ALREADY_ENABLED');
      const now = this.clock.now();
      if (
        !record?.pendingSecretEncrypted ||
        !record.pendingExpiresAt ||
        record.pendingExpiresAt <= now ||
        record.pendingSessionId !== session.id
      ) {
        throw new AppError('SETUP_NOT_PENDING');
      }
      this.budget.assertAvailable(user);
      const secret = this.cipher.decrypt(record.pendingSecretEncrypted, aad(user.id));
      const step = matchTotpStep(secret, code, now);
      if (step === null) {
        await this.budget.recordFailure(user);
        return null; // commit the failure count
      }
      await this.repository.enable(user.id, record.pendingSecretEncrypted, step, now);
      await this.budget.reset(user);
      await this.sessions.clearReauth(user.id);
      return this.issueBackupCodes(user.id);
    });
    if (!backupCodes) throw new AppError('INVALID_CODE', { confirmation: true });
    this.log.record('two_factor_enabled', { userId: auth.userId, sessionId: auth.sessionId });
    return { backupCodes };
  }

  async disable(auth: AuthContext): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.authorizeChange(auth);
      await this.repository.remove(auth.userId);
    });
    this.log.record('two_factor_disabled', { userId: auth.userId, sessionId: auth.sessionId });
  }

  async regenerateBackupCodes(auth: AuthContext): Promise<BackupCodesResponse> {
    const backupCodes = await this.unitOfWork.run(async () => {
      await this.authorizeChange(auth);
      return this.issueBackupCodes(auth.userId);
    });
    this.log.record('backup_codes_regenerated', { userId: auth.userId, sessionId: auth.sessionId });
    return { backupCodes };
  }

  private async authorizeChange(auth: AuthContext): Promise<void> {
    await this.lockUser(auth.userId);
    const record = await this.repository.lock(auth.userId);
    const session = await this.sessions.lockCurrent(auth);
    if (!record?.enabledAt) throw new AppError('TWO_FACTOR_NOT_ENABLED');
    await this.sessions.consumeReauth(session, ['PASSWORD', 'TOTP']);
  }

  private async lockUser(userId: string): Promise<User> {
    const user = await this.users.lock(userId);
    if (!user) throw new AppError('UNAUTHENTICATED');
    return user;
  }

  private async issueBackupCodes(userId: string): Promise<string[]> {
    const codes = Array.from({ length: BACKUP_CODE_COUNT }, generateBackupCode);
    await this.repository.replaceBackupCodes(userId, codes.map(sha256), this.clock.now());
    return codes.map((code) => code.match(/.{4}/g)!.join('-'));
  }
}
