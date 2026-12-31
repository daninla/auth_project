import { AsyncLocalStorage } from 'node:async_hooks';
import { Logger } from '@nestjs/common';
import { SecurityLog, type SecurityEvent } from '../../common/security/ports.js';

export const requestIdStore = new AsyncLocalStorage<string>();

export class NestSecurityLog extends SecurityLog {
  private readonly logger = new Logger('Security');

  record(
    event: SecurityEvent,
    context: { userId?: string; sessionId?: string; ip?: string | null } = {},
  ): void {
    this.logger.log(JSON.stringify({ event, requestId: requestIdStore.getStore(), ...context }));
  }
}
