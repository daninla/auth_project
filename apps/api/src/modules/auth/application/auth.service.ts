import type { PasswordHasher, SecurityLog } from '../../../common/security/ports.js';
import {
  AUTH_METHOD,
  type LoginInput,
  type ReauthenticateInput,
  type RegisterInput,
  type RegisterResponse,
  type VerifyTwoFactorInput,
} from '@auth/contracts';
import { AppError } from '../../../common/app-error.js';
import type { Clock } from '../../../common/clock.js';
import type { AuthContext, ClientInfo } from '../../../common/request-context.js';
import type { UnitOfWork } from '../../../common/unit-of-work.js';
import { generateOpaqueToken, sha256 } from '../../../common/security/opaque-token.js';
import { assertAcceptablePassword } from '../../../common/security/password-policy.js';
import type { IssuedSession, SessionsService } from '../../sessions/index.js';
import type { TwoFactorService } from '../../two-factor/index.js';
import type { SecondFactorBudget, UsersRepository } from '../../users/index.js';
import type { TwoFactorChallengesRepository } from './two-factor-challenges.repository.js';

const MAX_CHALLENGE_ATTEMPTS = 5;
const CHALLENGE_RETENTION_MS = 7 * 86_400_000;

export type LoginOutcome =
  | { status: 'authenticated'; session: IssuedSession }
  | { status: '2fa_required'; challengeToken: string; expiresIn: number };

export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly sessions: SessionsService,
    private readonly twoFactor: TwoFactorService,
    private readonly challenges: TwoFactorChallengesRepository,
    private readonly budget: SecondFactorBudget,
    private readonly hasher: PasswordHasher,
    private readonly unitOfWork: UnitOfWork,
    private readonly clock: Clock,
    private readonly log: SecurityLog,
    private readonly settings: { challengeTtlSeconds: number },
  ) {}

  async register(
    { email, password }: RegisterInput,
    client: ClientInfo,
  ): Promise<RegisterResponse> {
    assertAcceptablePassword(password, email);
    const user = await this.users.create(email, await this.hasher.hash(password));
    this.log.record('registered', { userId: user.id, ip: client.ip });
    return { user: { id: user.id, email: user.email, createdAt: user.createdAt.toISOString() } };
  }

  async login({ email, password }: LoginInput, client: ClientInfo): Promise<LoginOutcome> {
    const user = await this.users.findByEmail(email);
    const valid = user
      ? await this.hasher.verify(user.passwordHash, password)
      : await this.hasher.verifyDummy(password);
    if (!user || !valid) {
      this.log.record('login_failed', { userId: user?.id, ip: client.ip });
      throw new AppError('INVALID_CREDENTIALS');
    }
    const upgradedHash = this.hasher.needsRehash(user.passwordHash)
      ? await this.hasher.hash(password)
      : null;

    const outcome = await this.unitOfWork.run<LoginOutcome>(async () => {
      // A concurrent password change or reset must not be followed by a new session.
      const locked = await this.users.lock(user.id);
      if (!locked || locked.credentialVersion !== user.credentialVersion) {
        throw new AppError('INVALID_CREDENTIALS');
      }
      if (upgradedHash) await this.users.rehash(user.id, user.passwordHash, upgradedHash);

      if (!(await this.twoFactor.isEnabled(user.id))) {
        return { status: 'authenticated', session: await this.sessions.create(user.id, client) };
      }
      const challengeToken = generateOpaqueToken();
      const now = this.clock.now();
      await this.challenges.create({
        userId: user.id,
        tokenHash: sha256(challengeToken),
        credentialVersion: locked.credentialVersion,
        createdAt: now,
        expiresAt: new Date(now.getTime() + this.settings.challengeTtlSeconds * 1000),
      });
      return {
        status: '2fa_required',
        challengeToken,
        expiresIn: this.settings.challengeTtlSeconds,
      };
    });
    if (outcome.status === 'authenticated')
      this.log.record('login_succeeded', { userId: user.id, ip: client.ip });
    return outcome;
  }

  async verifyTwoFactor(input: VerifyTwoFactorInput, client: ClientInfo): Promise<IssuedSession> {
    const found = await this.challenges.findByHash(sha256(input.challengeToken));
    if (!found) throw new AppError('CHALLENGE_INVALID');

    // Wrong codes are returned, not thrown, so that the counters commit.
    const session = await this.unitOfWork.run(async () => {
      const user = await this.users.lock(found.userId);
      const challenge = await this.challenges.lock(found.id);
      if (
        !user ||
        !challenge ||
        challenge.usedAt ||
        challenge.expiresAt <= this.clock.now() ||
        challenge.credentialVersion !== user.credentialVersion ||
        challenge.failedAttempts >= MAX_CHALLENGE_ATTEMPTS ||
        !(await this.twoFactor.isEnabled(user.id))
      ) {
        throw new AppError('CHALLENGE_INVALID');
      }
      this.budget.assertAvailable(user);
      if (!(await this.twoFactor.consumeFactor(user.id, input))) {
        await this.challenges.recordFailure(challenge.id);
        await this.budget.recordFailure(user);
        return null;
      }
      if (!(await this.challenges.markUsed(challenge.id, this.clock.now()))) {
        throw new AppError('CHALLENGE_INVALID');
      }
      await this.budget.reset(user);
      return this.sessions.create(user.id, client);
    });

    if (!session) {
      this.log.record('second_factor_failed', { userId: found.userId, ip: client.ip });
      throw new AppError('INVALID_CODE');
    }
    this.log.record('login_succeeded', { userId: found.userId, ip: client.ip });
    return session;
  }

  async reauthenticate(auth: AuthContext, input: ReauthenticateInput): Promise<Date> {
    return input.method === AUTH_METHOD.PASSWORD
      ? this.reauthenticateWithPassword(auth, input.password)
      : this.reauthenticateWithTotp(auth, input.code);
  }

  async cleanup(now: Date): Promise<void> {
    await this.challenges.deleteExpiredBefore(new Date(now.getTime() - CHALLENGE_RETENTION_MS));
  }

  private async reauthenticateWithPassword(auth: AuthContext, password: string): Promise<Date> {
    const user = await this.users.findById(auth.userId);
    const invalid = new AppError('INVALID_CREDENTIALS', {
      confirmation: true,
      message: 'Incorrect password',
    });
    if (!user || !(await this.hasher.verify(user.passwordHash, password))) {
      this.log.record('reauth_failed', { userId: auth.userId, sessionId: auth.sessionId });
      throw invalid;
    }

    return this.unitOfWork.run(async () => {
      const locked = await this.users.lock(user.id);
      if (locked?.credentialVersion !== user.credentialVersion) throw invalid;
      const session = await this.sessions.lockCurrent(auth);
      return this.sessions.recordReauth(session.id, 'PASSWORD');
    });
  }

  private async reauthenticateWithTotp(auth: AuthContext, code: string): Promise<Date> {
    const until = await this.unitOfWork.run(async () => {
      const user = await this.users.lock(auth.userId);
      if (!user) throw new AppError('UNAUTHENTICATED');
      const session = await this.sessions.lockCurrent(auth);
      if (!(await this.twoFactor.isEnabled(user.id))) throw new AppError('TWO_FACTOR_NOT_ENABLED');
      this.budget.assertAvailable(user);
      if (!(await this.twoFactor.consumeFactor(user.id, { method: AUTH_METHOD.TOTP, code }))) {
        await this.budget.recordFailure(user);
        return null;
      }
      await this.budget.reset(user);
      return this.sessions.recordReauth(session.id, 'TOTP');
    });
    if (!until) {
      this.log.record('reauth_failed', { userId: auth.userId, sessionId: auth.sessionId });
      throw new AppError('INVALID_CODE', { confirmation: true });
    }
    return until;
  }
}
