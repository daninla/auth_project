import type { ListSessionsQuery, SessionListResponse, Tokens } from '@auth/contracts';
import { AppError } from '../../../common/app-error.js';
import type { Clock } from '../../../common/clock.js';
import type { AuthContext, ClientInfo } from '../../../common/request-context.js';
import type { UnitOfWork } from '../../../common/unit-of-work.js';
import type { AccessTokenService } from '../../../platform/crypto/access-token.js';
import { generateOpaqueToken, sha256 } from '../../../platform/crypto/opaque-token.js';
import type { SecurityLog } from '../../../platform/logging/security-log.js';
import type { UsersRepository } from '../../users/index.js';
import {
  sessionStatus,
  type ReauthMethod,
  type RevokeReason,
  type SessionRecord,
} from '../domain/session.js';
import { describeUserAgent } from '../domain/user-agent.js';
import type { SessionsRepository } from './sessions.repository.js';

const ACTIVITY_WRITE_INTERVAL_MS = 60_000;
const CLEANUP_BATCH = 1000;

export interface SessionSettings {
  idleTtlSeconds: number;
  absoluteTtlSeconds: number;
  reauthTtlSeconds: number;
  retentionDays: number;
}

export interface IssuedSession {
  tokens: Tokens;
  refreshToken: string;
  refreshExpiresAt: Date;
}

const after = (date: Date, seconds: number) => new Date(date.getTime() + seconds * 1000);
const earliest = (a: Date, b: Date) => (a < b ? a : b);
const invalidRefresh = (clearRefreshCookie: boolean) =>
  new AppError('REFRESH_INVALID', { clearRefreshCookie });

export class SessionsService {
  constructor(
    private readonly sessions: SessionsRepository,
    private readonly users: UsersRepository,
    private readonly unitOfWork: UnitOfWork,
    private readonly accessTokens: AccessTokenService,
    private readonly clock: Clock,
    private readonly log: SecurityLog,
    private readonly settings: SessionSettings,
  ) {}

  async create(userId: string, client: ClientInfo): Promise<IssuedSession> {
    return this.unitOfWork.run(async () => {
      const now = this.clock.now();
      const expiresAt = after(now, this.settings.absoluteTtlSeconds);
      const session = await this.sessions.create({
        userId,
        ...describeUserAgent(client.userAgent),
        ipAddress: client.ip,
        now,
        expiresAt,
        idleExpiresAt: earliest(after(now, this.settings.idleTtlSeconds), expiresAt),
      });
      return (await this.issue(session, session.idleExpiresAt, now)).issued;
    });
  }

  async refresh(rawToken: string | undefined): Promise<IssuedSession> {
    if (!rawToken) throw invalidRefresh(false);
    const hash = sha256(rawToken);
    const found = await this.sessions.findToken(hash);
    if (!found) throw invalidRefresh(false);

    // Failures are returned, not thrown, so that a reuse revocation commits.
    const outcome = await this.unitOfWork.run(async () => {
      const session = await this.sessions.lock(found.sessionId);
      const token = await this.sessions.findToken(hash);
      const now = this.clock.now();
      if (!session || !token || sessionStatus(session, now) !== 'active')
        return { kind: 'dead' } as const;
      if (token.usedAt) {
        await this.sessions.revoke(
          { userId: session.userId, sessionId: session.id },
          'REFRESH_REUSE',
          now,
        );
        return { kind: 'reuse', session } as const;
      }
      if (token.revokedAt) return { kind: 'superseded' } as const;
      if (token.expiresAt <= now || !(await this.sessions.consumeToken(token.id, now))) {
        return { kind: 'dead' } as const;
      }
      const idleExpiresAt = earliest(after(now, this.settings.idleTtlSeconds), session.expiresAt);
      const { issued, tokenId } = await this.issue(session, idleExpiresAt, now);
      await this.sessions.linkReplacement(token.id, tokenId);
      await this.sessions.extendIdle(session.id, idleExpiresAt, now);
      return { kind: 'rotated', issued } as const;
    });

    if (outcome.kind === 'rotated') return outcome.issued;
    if (outcome.kind === 'reuse') {
      this.log.record('refresh_reuse_detected', {
        userId: outcome.session.userId,
        sessionId: outcome.session.id,
      });
    }
    throw invalidRefresh(outcome.kind !== 'superseded');
  }

  /** Ends the session a refresh cookie belongs to, even if that token is used or expired. */
  async endByRefreshToken(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const token = await this.sessions.findToken(sha256(rawToken));
    if (!token) return;
    await this.unitOfWork.run(async () => {
      await this.users.lock(token.userId);
      await this.sessions.revoke(
        { userId: token.userId, sessionId: token.sessionId },
        'LOGOUT',
        this.clock.now(),
      );
    });
    this.log.record('sessions_revoked', { userId: token.userId, sessionId: token.sessionId });
  }

  async authenticate(accessToken: string): Promise<AuthContext | null> {
    const claims = await this.accessTokens.verify(accessToken);
    if (!claims) return null;
    const session = await this.sessions.findById(claims.sessionId);
    const now = this.clock.now();
    if (
      !session ||
      session.userId !== claims.userId ||
      session.tokenVersion !== claims.version ||
      sessionStatus(session, now) !== 'active'
    ) {
      return null;
    }
    const threshold = new Date(now.getTime() - ACTIVITY_WRITE_INTERVAL_MS);
    if (session.lastActivityAt < threshold) await this.sessions.touch(session.id, now, threshold);
    return { userId: session.userId, sessionId: session.id };
  }

  /** Re-checks the caller's session under lock; every authenticated mutation goes through this. */
  async lockCurrent(auth: AuthContext): Promise<SessionRecord> {
    const session = await this.sessions.lock(auth.sessionId);
    if (
      !session ||
      session.userId !== auth.userId ||
      sessionStatus(session, this.clock.now()) !== 'active'
    ) {
      throw new AppError('UNAUTHENTICATED');
    }
    return session;
  }

  async recordReauth(sessionId: string, method: ReauthMethod): Promise<Date> {
    const now = this.clock.now();
    await this.sessions.setReauth(sessionId, now, method);
    return after(now, this.settings.reauthTtlSeconds);
  }

  /** Re-authentication is single use: a successful check clears it. */
  async consumeReauth(session: SessionRecord, accepted: ReauthMethod[]): Promise<void> {
    const { reauthenticatedAt, reauthMethod } = session;
    if (
      !reauthenticatedAt ||
      !reauthMethod ||
      !accepted.includes(reauthMethod) ||
      after(reauthenticatedAt, this.settings.reauthTtlSeconds) <= this.clock.now()
    ) {
      throw new AppError('REAUTH_REQUIRED');
    }
    await this.sessions.clearSessionReauth(session.id);
  }

  clearReauth(userId: string): Promise<void> {
    return this.sessions.clearReauth(userId);
  }

  /** Replaces the current session's tokens; older access tokens stop working immediately. */
  async rotateCurrent(session: SessionRecord): Promise<IssuedSession> {
    const now = this.clock.now();
    const idleExpiresAt = earliest(after(now, this.settings.idleTtlSeconds), session.expiresAt);
    await this.sessions.revokeLiveTokens(session.id, now);
    const tokenVersion = await this.sessions.bumpTokenVersion(session.id);
    await this.sessions.extendIdle(session.id, idleExpiresAt, now);
    return (await this.issue({ ...session, tokenVersion }, idleExpiresAt, now)).issued;
  }

  revokeAll(userId: string, reason: RevokeReason): Promise<number> {
    return this.sessions.revoke({ userId }, reason, this.clock.now());
  }

  revokeOthers(auth: AuthContext, reason: RevokeReason): Promise<number> {
    return this.sessions.revoke(
      { userId: auth.userId, exceptSessionId: auth.sessionId },
      reason,
      this.clock.now(),
    );
  }

  async logoutOthers(auth: AuthContext): Promise<number> {
    const count = await this.unitOfWork.run(async () => {
      await this.users.lock(auth.userId);
      await this.lockCurrent(auth);
      return this.revokeOthers(auth, 'LOGOUT_OTHERS');
    });
    this.log.record('sessions_revoked', { userId: auth.userId, sessionId: auth.sessionId });
    return count;
  }

  /** Idempotent. Another user's session is indistinguishable from a missing one. */
  async revokeOne(auth: AuthContext, targetId: string): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.users.lock(auth.userId);
      await this.lockCurrent(auth);
      const target = await this.sessions.findById(targetId);
      if (!target || target.userId !== auth.userId) throw new AppError('SESSION_NOT_FOUND');
      await this.sessions.revoke(
        { userId: auth.userId, sessionId: targetId },
        'USER_REVOKED',
        this.clock.now(),
      );
    });
    this.log.record('sessions_revoked', { userId: auth.userId, sessionId: targetId });
  }

  async list(auth: AuthContext, query: ListSessionsQuery): Promise<SessionListResponse> {
    const rows = await this.sessions.listByUser(auth.userId, query.limit + 1, query.cursor);
    const page = rows.slice(0, query.limit);
    const now = this.clock.now();
    return {
      items: page.map((session) => ({
        id: session.id,
        current: session.id === auth.sessionId,
        status: sessionStatus(session, now),
        deviceName: session.deviceName,
        browser: session.browser,
        ipAddress: session.ipAddress,
        createdAt: session.createdAt.toISOString(),
        lastActivityAt: session.lastActivityAt.toISOString(),
        expiresAt: session.idleExpiresAt.toISOString(),
        revokedAt: session.revokedAt?.toISOString() ?? null,
      })),
      nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async cleanup(now: Date): Promise<void> {
    const cutoff = new Date(now.getTime() - this.settings.retentionDays * 86_400_000);
    while ((await this.sessions.deleteEndedBefore(cutoff, CLEANUP_BATCH)) === CLEANUP_BATCH);
  }

  private async issue(session: SessionRecord, expiresAt: Date, now: Date) {
    const refreshToken = generateOpaqueToken();
    const tokenId = await this.sessions.insertToken(
      session.id,
      sha256(refreshToken),
      expiresAt,
      now,
    );
    const accessToken = await this.accessTokens.sign({
      userId: session.userId,
      sessionId: session.id,
      version: session.tokenVersion,
    });
    const issued: IssuedSession = {
      tokens: { accessToken, expiresIn: this.accessTokens.ttlSeconds },
      refreshToken,
      refreshExpiresAt: expiresAt,
    };
    return { issued, tokenId };
  }
}
