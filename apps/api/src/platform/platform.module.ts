import {
  Global,
  Module,
  type DynamicModule,
  type OnApplicationShutdown,
  Inject,
} from '@nestjs/common';
import { Clock, SystemClock } from '../common/clock.js';
import { UnitOfWork } from '../common/unit-of-work.js';
import {
  AccessTokenService,
  PasswordHasher,
  SecretCipher,
  SecurityLog,
} from '../common/security/ports.js';
import { AppConfig } from './config/config.js';
import { JwtAccessTokenService } from './crypto/access-token.js';
import { Argon2PasswordHasher } from './crypto/password-hasher.js';
import { AesGcmSecretCipher } from './crypto/secret-cipher.js';
import { Database } from './database/database.js';
import { RefreshCookie } from './http/cookies.js';
import { RateLimiter } from './http/rate-limit.js';
import { NestSecurityLog } from './logging/security-log.js';

@Global()
@Module({})
export class PlatformModule implements OnApplicationShutdown {
  constructor(@Inject(Database) private readonly database: Database) {}

  static register(config: AppConfig, clock: Clock = new SystemClock()): DynamicModule {
    const { env } = config;
    const providers = [
      { provide: AppConfig, useValue: config },
      { provide: Clock, useValue: clock },
      { provide: Database, useFactory: () => new Database(env.DATABASE_URL) },
      { provide: UnitOfWork, useExisting: Database },
      {
        provide: PasswordHasher,
        useValue: new Argon2PasswordHasher({
          memoryCost: env.ARGON2_MEMORY_KIB,
          timeCost: env.ARGON2_TIME_COST,
          parallelism: env.ARGON2_PARALLELISM,
        }),
      },
      {
        provide: SecretCipher,
        useValue: new AesGcmSecretCipher(env.TOTP_ENCRYPTION_KEYS, env.TOTP_ACTIVE_KEY_ID),
      },
      {
        provide: AccessTokenService,
        useValue: new JwtAccessTokenService(
          {
            secret: env.JWT_SECRET,
            issuer: env.JWT_ISSUER,
            audience: env.JWT_AUDIENCE,
            ttlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
          },
          clock,
        ),
      },
      { provide: RefreshCookie, useValue: new RefreshCookie(config) },
      { provide: SecurityLog, useValue: new NestSecurityLog() },
      RateLimiter,
    ];
    return { module: PlatformModule, providers, exports: providers };
  }

  async onApplicationShutdown(): Promise<void> {
    await this.database.close();
  }
}
