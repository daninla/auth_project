import { Logger, Module } from '@nestjs/common';
import { Clock } from '../../common/clock.js';
import { UnitOfWork } from '../../common/unit-of-work.js';
import { AppConfig } from '../../platform/config/config.js';
import { PasswordHasher } from '../../platform/crypto/password-hasher.js';
import { Database } from '../../platform/database/database.js';
import { SecurityLog } from '../../platform/logging/security-log.js';
import { SessionsModule, SessionsService } from '../sessions/index.js';
import { TwoFactorModule, TwoFactorService } from '../two-factor/index.js';
import { UsersModule, UsersRepository } from '../users/index.js';
import { PasswordService } from './application/password.service.js';
import { ProfileService } from './application/profile.service.js';
import { ResetDelivery } from './application/reset-delivery.js';
import { ResetTokensRepository } from './application/reset-tokens.repository.js';
import { PrismaResetTokensRepository } from './infrastructure/prisma-reset-tokens.repository.js';
import { FileResetDelivery, NoopResetDelivery } from './infrastructure/reset-delivery.js';
import { AccountController } from './presentation/account.controller.js';

@Module({
  imports: [UsersModule, SessionsModule, TwoFactorModule],
  controllers: [AccountController],
  providers: [
    {
      provide: ResetTokensRepository,
      useFactory: (db: Database) => new PrismaResetTokensRepository(db),
      inject: [Database],
    },
    {
      provide: ResetDelivery,
      useFactory: ({ env }: AppConfig) =>
        env.PASSWORD_RESET_DELIVERY === 'file'
          ? new FileResetDelivery(env.DEV_OUTBOX_DIR)
          : new NoopResetDelivery(),
      inject: [AppConfig],
    },
    {
      provide: PasswordService,
      useFactory: (
        users: UsersRepository,
        sessions: SessionsService,
        twoFactor: TwoFactorService,
        resetTokens: ResetTokensRepository,
        delivery: ResetDelivery,
        hasher: PasswordHasher,
        unitOfWork: UnitOfWork,
        clock: Clock,
        log: SecurityLog,
        config: AppConfig,
      ) =>
        new PasswordService(
          users,
          sessions,
          twoFactor,
          resetTokens,
          delivery,
          hasher,
          unitOfWork,
          clock,
          log,
          {
            resetTtlSeconds: config.env.RESET_TOKEN_TTL_SECONDS,
            webOrigin: config.webOrigins[0]!,
            onDeliveryError: () =>
              new Logger('ResetDelivery').error('Password reset delivery failed'),
          },
        ),
      inject: [
        UsersRepository,
        SessionsService,
        TwoFactorService,
        ResetTokensRepository,
        ResetDelivery,
        PasswordHasher,
        UnitOfWork,
        Clock,
        SecurityLog,
        AppConfig,
      ],
    },
    {
      provide: ProfileService,
      useFactory: (users: UsersRepository, twoFactor: TwoFactorService) =>
        new ProfileService(users, twoFactor),
      inject: [UsersRepository, TwoFactorService],
    },
  ],
  exports: [PasswordService],
})
export class AccountModule {}
