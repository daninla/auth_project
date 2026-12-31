import { Module } from '@nestjs/common';
import { Clock } from '../../common/clock.js';
import { UnitOfWork } from '../../common/unit-of-work.js';
import { AppConfig } from '../../platform/config/config.js';
import { PasswordHasher } from '../../platform/crypto/password-hasher.js';
import { Database } from '../../platform/database/database.js';
import { SecurityLog } from '../../platform/logging/security-log.js';
import { SessionsModule, SessionsService } from '../sessions/index.js';
import { TwoFactorModule, TwoFactorService } from '../two-factor/index.js';
import { SecondFactorBudget, UsersModule, UsersRepository } from '../users/index.js';
import { AuthService } from './application/auth.service.js';
import { ChallengesRepository } from './application/challenges.repository.js';
import { PrismaChallengesRepository } from './infrastructure/prisma-challenges.repository.js';
import { AuthController } from './presentation/auth.controller.js';

@Module({
  imports: [UsersModule, SessionsModule, TwoFactorModule],
  controllers: [AuthController],
  providers: [
    {
      provide: ChallengesRepository,
      useFactory: (db: Database) => new PrismaChallengesRepository(db),
      inject: [Database],
    },
    {
      provide: AuthService,
      useFactory: (
        users: UsersRepository,
        sessions: SessionsService,
        twoFactor: TwoFactorService,
        challenges: ChallengesRepository,
        budget: SecondFactorBudget,
        hasher: PasswordHasher,
        unitOfWork: UnitOfWork,
        clock: Clock,
        log: SecurityLog,
        { env }: AppConfig,
      ) =>
        new AuthService(
          users,
          sessions,
          twoFactor,
          challenges,
          budget,
          hasher,
          unitOfWork,
          clock,
          log,
          {
            challengeTtlSeconds: env.CHALLENGE_TTL_SECONDS,
          },
        ),
      inject: [
        UsersRepository,
        SessionsService,
        TwoFactorService,
        ChallengesRepository,
        SecondFactorBudget,
        PasswordHasher,
        UnitOfWork,
        Clock,
        SecurityLog,
        AppConfig,
      ],
    },
  ],
  exports: [AuthService],
})
export class AuthModule {}
