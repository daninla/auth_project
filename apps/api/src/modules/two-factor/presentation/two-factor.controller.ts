import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import { confirmTwoFactorSchema, type ConfirmTwoFactorInput } from '@auth/contracts';
import type { AuthContext } from '../../../common/request-context.js';
import { CurrentAuth, RateLimit } from '../../../platform/http/decorators.js';
import { ZodPipe } from '../../../platform/http/zod.pipe.js';
import { TwoFactorService } from '../application/two-factor.service.js';

const FIVE_PER_15_MIN = { limit: 5, windowSeconds: 900, by: 'user' } as const;

@Controller('2fa')
export class TwoFactorController {
  constructor(@Inject(TwoFactorService) private readonly twoFactor: TwoFactorService) {}

  @Post('setup')
  @HttpCode(200)
  @RateLimit(FIVE_PER_15_MIN)
  setup(@CurrentAuth() auth: AuthContext) {
    return this.twoFactor.setup(auth);
  }

  @Post('confirm')
  @HttpCode(200)
  @RateLimit(FIVE_PER_15_MIN)
  confirm(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(confirmTwoFactorSchema)) body: ConfirmTwoFactorInput,
  ) {
    return this.twoFactor.confirm(auth, body.code);
  }

  @Post('disable')
  @HttpCode(204)
  @RateLimit(FIVE_PER_15_MIN)
  disable(@CurrentAuth() auth: AuthContext) {
    return this.twoFactor.disable(auth);
  }

  @Post('backup-codes/regenerate')
  @HttpCode(200)
  @RateLimit({ limit: 5, windowSeconds: 3600, by: 'user' })
  regenerate(@CurrentAuth() auth: AuthContext) {
    return this.twoFactor.regenerateBackupCodes(auth);
  }
}
