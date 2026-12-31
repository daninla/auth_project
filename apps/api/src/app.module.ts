import {
  Inject,
  Injectable,
  Logger,
  Module,
  type DynamicModule,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Clock } from './common/clock.js';
import { AccountModule } from './modules/account/account.module.js';
import { PasswordService } from './modules/account/application/password.service.js';
import { AuthService } from './modules/auth/application/auth.service.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { AccessGuard, SessionsModule, SessionsService } from './modules/sessions/index.js';
import { TwoFactorModule } from './modules/two-factor/index.js';
import type { AppConfig } from './platform/config/config.js';
import { CsrfGuard } from './platform/http/csrf.guard.js';
import { ErrorFilter } from './platform/http/error.filter.js';
import { AnonymousRateGuard, UserRateGuard } from './platform/http/rate-limit.js';
import { PlatformModule } from './platform/platform.module.js';

const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
const FIRST_CLEANUP_MS = 60 * 1000;

@Injectable()
export class CleanupJob implements OnApplicationBootstrap, OnApplicationShutdown {
  private timers: NodeJS.Timeout[] = [];

  constructor(
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  onApplicationBootstrap(): void {
    const run = () => {
      this.run().catch(() => new Logger('Cleanup').error('Cleanup failed'));
    };
    // The first run does not wait a day, so frequent restarts cannot starve the job.
    this.timers = [setTimeout(run, FIRST_CLEANUP_MS), setInterval(run, CLEANUP_INTERVAL_MS)];
    this.timers.forEach((timer) => timer.unref());
  }

  onApplicationShutdown(): void {
    this.timers.forEach((timer) => clearTimeout(timer));
  }

  async run(): Promise<void> {
    const now = this.clock.now();
    await this.sessions.cleanup(now);
    await this.auth.cleanup(now);
    await this.passwords.cleanup(now);
  }
}

@Module({})
export class AppModule {
  static register(config: AppConfig, clock?: Clock): DynamicModule {
    return {
      module: AppModule,
      imports: [
        PlatformModule.register(config, clock),
        SessionsModule,
        TwoFactorModule,
        AuthModule,
        AccountModule,
      ],
      providers: [
        CleanupJob,
        { provide: APP_FILTER, useClass: ErrorFilter },
        // Order matters: origin check, anonymous limits, authentication, per-user limits.
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: AnonymousRateGuard },
        { provide: APP_GUARD, useClass: AccessGuard },
        { provide: APP_GUARD, useClass: UserRateGuard },
      ],
    };
  }
}
