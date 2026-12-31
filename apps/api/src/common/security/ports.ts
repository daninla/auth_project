/** What application code needs from the security infrastructure. */

export abstract class PasswordHasher {
  abstract hash(password: string): Promise<string>;
  abstract verify(hash: string, password: string): Promise<boolean>;
  /** Spends the same work as a real check so unknown accounts are not distinguishable. */
  abstract verifyDummy(password: string): Promise<false>;
  abstract needsRehash(hash: string): boolean;
}

export abstract class SecretCipher {
  abstract encrypt(plaintext: string, aad: string): string;
  abstract decrypt(envelope: string, aad: string): string;
}

export interface AccessClaims {
  userId: string;
  sessionId: string;
  version: number;
}

export abstract class AccessTokenService {
  abstract readonly ttlSeconds: number;
  abstract sign(claims: AccessClaims): Promise<string>;
  abstract verify(token: string): Promise<AccessClaims | null>;
}

export type SecurityEvent =
  | 'registered'
  | 'login_succeeded'
  | 'login_failed'
  | 'second_factor_failed'
  | 'reauth_failed'
  | 'password_change_failed'
  | 'refresh_reuse_detected'
  | 'sessions_revoked'
  | 'password_changed'
  | 'password_reset_requested'
  | 'password_reset'
  | 'two_factor_enabled'
  | 'two_factor_disabled'
  | 'backup_codes_regenerated';

export abstract class SecurityLog {
  /** Only identifiers are accepted, so secrets cannot reach the log through this API. */
  abstract record(
    event: SecurityEvent,
    context?: { userId?: string; sessionId?: string; ip?: string | null },
  ): void;
}
