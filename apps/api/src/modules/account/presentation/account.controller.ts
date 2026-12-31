import { Body, Controller, Get, HttpCode, Inject, Post, Res } from '@nestjs/common';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  type ChangePasswordInput,
  type ForgotPasswordInput,
  type MessageResponse,
  type ResetPasswordInput,
  type Tokens,
} from '@auth/contracts';
import type { Response } from 'express';
import { Clock } from '../../../common/clock.js';
import type { AuthContext } from '../../../common/request-context.js';
import { RefreshCookie } from '../../../platform/http/cookies.js';
import {
  CookieEndpoint,
  CurrentAuth,
  Public,
  RateLimit,
} from '../../../platform/http/decorators.js';
import { ZodPipe } from '../../../platform/http/zod.pipe.js';
import { PasswordService } from '../application/password.service.js';
import { ProfileService } from '../application/profile.service.js';

@Controller()
export class AccountController {
  constructor(
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(ProfileService) private readonly profiles: ProfileService,
    @Inject(RefreshCookie) private readonly cookie: RefreshCookie,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  @Get('users/me')
  me(@CurrentAuth() auth: AuthContext) {
    return this.profiles.me(auth.userId);
  }

  @Post('password/forgot')
  @HttpCode(202)
  @Public()
  @RateLimit(
    { limit: 3, windowSeconds: 3600, by: 'email' },
    { limit: 10, windowSeconds: 3600, by: 'ip' },
  )
  async forgot(
    @Body(new ZodPipe(forgotPasswordSchema)) body: ForgotPasswordInput,
  ): Promise<MessageResponse> {
    await this.passwords.requestReset(body.email);
    return { message: 'If an account exists for this email, a reset link has been sent.' };
  }

  @Post('password/reset')
  @HttpCode(204)
  @Public()
  @CookieEndpoint()
  @RateLimit({ limit: 10, windowSeconds: 3600, by: 'ip' })
  async reset(
    @Body(new ZodPipe(resetPasswordSchema)) body: ResetPasswordInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.passwords.reset(body);
    this.cookie.clear(response);
  }

  @Post('password/change')
  @HttpCode(200)
  @CookieEndpoint()
  @RateLimit({ limit: 5, windowSeconds: 900, by: 'user' })
  async change(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(changePasswordSchema)) body: ChangePasswordInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Tokens> {
    const session = await this.passwords.change(auth, body);
    this.cookie.set(response, session.refreshToken, session.refreshExpiresAt, this.clock.now());
    return session.tokens;
  }
}
