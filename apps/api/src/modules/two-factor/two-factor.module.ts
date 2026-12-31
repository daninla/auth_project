import { Module } from '@nestjs/common';
import { Clock } from '../../common/clock.js';
import { UnitOfWork } from '../../common/unit-of-work.js';
import { AppConfig } from '../../platform/config/config.js';
import { SecretCipher } from '../../platform/crypto/secret-cipher.js';
import { Database } from '../../platform/database/database.js';
import { SecurityLog } from '../../platform/logging/security-log.js';
import { SessionsModule, SessionsService } from '../sessions/index.js';
import { SecondFactorBudget, UsersModule, UsersRepository } from '../users/index.js';
import { TwoFactorRepository } from './application/two-factor.repository.js';
import { TwoFactorService } from './application/two-factor.service.js';
import { PrismaTwoFactorRepository } from './infrastructure/prisma-two-factor.repository.js';
import { TwoFactorController } from './presentation/two-factor.controller.js';

@Module({
  imports: [UsersModule, SessionsModule],
  controllers: [TwoFactorController],
  providers: [
    {
      provide: TwoFactorRepository,
      useFactory: (db: Database) => new PrismaTwoFactorRepository(db),
      inject: [Database],
    },
    {
      provide: TwoFactorService,
      useFactory: (
        repository: TwoFactorRepository,
        users: UsersRepository,
        sessions: SessionsService,
        budget: SecondFactorBudget,
        unitOfWork: UnitOfWork,
        cipher: SecretCipher,
        clock: Clock,
        log: SecurityLog,
        { env }: AppConfig,
      ) =>
        new TwoFactorService(repository, users, sessions, budget, unitOfWork, cipher, clock, log, {
          issuer: env.TOTP_ISSUER,
          setupTtlSeconds: env.TOTP_SETUP_TTL_SECONDS,
        }),
      inject: [
        TwoFactorRepository,
        UsersRepository,
        SessionsService,
        SecondFactorBudget,
        UnitOfWork,
        SecretCipher,
        Clock,
        SecurityLog,
        AppConfig,
      ],
    },
  ],
  exports: [TwoFactorService],
})
export class TwoFactorModule {}
