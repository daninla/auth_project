import { Logger } from '@nestjs/common';

export type SecurityEvent =
  | 'registered'
  | 'login_succeeded'
  | 'login_failed'
  | 'second_factor_failed'
  | 'refresh_reuse_detected'
  | 'sessions_revoked'
  | 'password_changed'
  | 'password_reset_requested'
  | 'password_reset'
  | 'two_factor_enabled'
  | 'two_factor_disabled'
  | 'backup_codes_regenerated';

/** Only identifiers are accepted, so secrets cannot reach the log through this API. */
export class SecurityLog {
  private readonly logger = new Logger('Security');

  record(
    event: SecurityEvent,
    context: { userId?: string; sessionId?: string; ip?: string | null } = {},
  ): void {
    this.logger.log(JSON.stringify({ event, ...context }));
  }
}
