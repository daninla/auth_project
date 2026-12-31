import { PasswordHasher, SecurityLog } from '../../common/security/ports.js';
import { Module } from '@nestjs/common';
import { Clock } from '../../common/clock.js';
import { UnitOfWork } from '../../common/unit-of-work.js';
import { AppConfig } from '../../platform/config/config.js';
import { Database } from '../../platform/database/database.js';
import { SessionsModule, SessionsService } from '../sessions/index.js';
import { TwoFactorModule, TwoFactorService } from '../two-factor/index.js';
import { SecondFactorBudget, UsersModule, UsersRepository } from '../users/index.js';
import { AuthService } from './application/auth.service.js';
import { TwoFactorChallengesRepository } from './application/two-factor-challenges.repository.js';
import { PrismaTwoFactorChallengesRepository } from './infrastructure/prisma-two-factor-challenges.repository.js';
import { AuthController } from './presentation/auth.controller.js';

@Module({
  imports: [UsersModule, SessionsModule, TwoFactorModule],
  controllers: [AuthController],
  providers: [
    {
      provide: TwoFactorChallengesRepository,
      useFactory: (db: Database) => new PrismaTwoFactorChallengesRepository(db),
      inject: [Database],
    },
    {
      provide: AuthService,
      useFactory: (
        users: UsersRepository,
        sessions: SessionsService,
        twoFactor: TwoFactorService,
        challenges: TwoFactorChallengesRepository,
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
        TwoFactorChallengesRepository,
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
