export type SessionStatus = 'active' | 'revoked' | 'expired';

export type RevokeReason =
  | 'LOGOUT'
  | 'USER_REVOKED'
  | 'LOGOUT_OTHERS'
  | 'PASSWORD_CHANGE'
  | 'PASSWORD_RESET'
  | 'REFRESH_REUSE';

export type ReauthMethod = 'PASSWORD' | 'TOTP';

export interface SessionRecord {
  id: string;
  userId: string;
  deviceName: string | null;
  browser: string | null;
  ipAddress: string | null;
  createdAt: Date;
  lastActivityAt: Date;
  idleExpiresAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  tokenVersion: number;
  reauthenticatedAt: Date | null;
  reauthMethod: ReauthMethod | null;
}

export interface RefreshTokenRecord {
  id: string;
  sessionId: string;
  userId: string;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
}

export function sessionStatus(session: SessionRecord, now: Date): SessionStatus {
  if (session.revokedAt) return 'revoked';
  if (session.idleExpiresAt <= now || session.expiresAt <= now) return 'expired';
  return 'active';
}
