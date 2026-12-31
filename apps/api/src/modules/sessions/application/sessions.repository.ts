import type {
  ReauthMethod,
  RefreshTokenRecord,
  RevokeReason,
  SessionRecord,
} from '../domain/session.js';

export interface NewSession {
  userId: string;
  deviceName: string | null;
  browser: string | null;
  ipAddress: string | null;
  now: Date;
  idleExpiresAt: Date;
  expiresAt: Date;
}

export interface SessionSelector {
  userId: string;
  sessionId?: string;
  exceptSessionId?: string;
}

export abstract class SessionsRepository {
  abstract create(session: NewSession): Promise<SessionRecord>;
  abstract findById(id: string): Promise<SessionRecord | null>;
  abstract lock(id: string): Promise<SessionRecord | null>;
  abstract listActive(
    userId: string,
    now: Date,
    limit: number,
    cursor?: string,
  ): Promise<SessionRecord[]>;
  /** Revokes matching sessions and their unused refresh tokens. Returns the number revoked. */
  abstract revoke(selector: SessionSelector, reason: RevokeReason, now: Date): Promise<number>;
  abstract setReauth(sessionId: string, at: Date, method: ReauthMethod): Promise<void>;
  abstract clearSessionReauth(sessionId: string): Promise<void>;
  abstract clearReauth(userId: string): Promise<void>;
  abstract touch(sessionId: string, now: Date, ifOlderThan: Date): Promise<void>;
  abstract extendIdle(sessionId: string, idleExpiresAt: Date, now: Date): Promise<void>;
  abstract bumpTokenVersion(sessionId: string): Promise<number>;

  abstract insertToken(
    sessionId: string,
    hash: Uint8Array<ArrayBuffer>,
    expiresAt: Date,
    now: Date,
  ): Promise<string>;
  abstract findToken(hash: Uint8Array<ArrayBuffer>): Promise<RefreshTokenRecord | null>;
  /** True only for the single caller that consumed a live token. */
  abstract consumeToken(id: string, now: Date): Promise<boolean>;
  abstract linkReplacement(id: string, replacementId: string): Promise<void>;
  /** Marks live tokens revoked (not used), so presenting them later is not treated as reuse. */
  abstract revokeLiveTokens(sessionId: string, now: Date): Promise<void>;

  abstract deleteEndedBefore(cutoff: Date, batch: number): Promise<number>;
}
