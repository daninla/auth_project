import { Module } from '@nestjs/common';
import { Clock } from '../../common/clock.js';
import { UnitOfWork } from '../../common/unit-of-work.js';
import { AppConfig } from '../../platform/config/config.js';
import { AccessTokenService } from '../../platform/crypto/access-token.js';
import { Database } from '../../platform/database/database.js';
import { SecurityLog } from '../../platform/logging/security-log.js';
import { UsersModule, UsersRepository } from '../users/index.js';
import { SessionsRepository } from './application/sessions.repository.js';
import { SessionsService } from './application/sessions.service.js';
import { PrismaSessionsRepository } from './infrastructure/prisma-sessions.repository.js';
import { SessionsController } from './presentation/sessions.controller.js';

@Module({
  imports: [UsersModule],
  controllers: [SessionsController],
  providers: [
    {
      provide: SessionsRepository,
      useFactory: (db: Database) => new PrismaSessionsRepository(db),
      inject: [Database],
    },
    {
      provide: SessionsService,
      useFactory: (
        repository: SessionsRepository,
        users: UsersRepository,
        unitOfWork: UnitOfWork,
        accessTokens: AccessTokenService,
        clock: Clock,
        log: SecurityLog,
        { env }: AppConfig,
      ) =>
        new SessionsService(repository, users, unitOfWork, accessTokens, clock, log, {
          idleTtlSeconds: env.SESSION_IDLE_TTL_SECONDS,
          absoluteTtlSeconds: env.SESSION_ABSOLUTE_TTL_SECONDS,
          reauthTtlSeconds: env.REAUTH_TTL_SECONDS,
          retentionDays: env.SESSION_RETENTION_DAYS,
        }),
      inject: [
        SessionsRepository,
        UsersRepository,
        UnitOfWork,
        AccessTokenService,
        Clock,
        SecurityLog,
        AppConfig,
      ],
    },
  ],
  exports: [SessionsService],
})
export class SessionsModule {}
