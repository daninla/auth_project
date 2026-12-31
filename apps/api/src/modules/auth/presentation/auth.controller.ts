import { Body, Controller, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import {
  loginSchema,
  reauthenticateSchema,
  registerSchema,
  verifyTwoFactorSchema,
  type LoginInput,
  type LoginResponse,
  type ReauthenticateInput,
  type RegisterInput,
  type Tokens,
  type VerifyTwoFactorInput,
} from '@auth/contracts';
import type { Request, Response } from 'express';
import { Clock } from '../../../common/clock.js';
import type { AuthContext, ClientInfo } from '../../../common/request-context.js';
import { REFRESH_COOKIE, RefreshCookie } from '../../../platform/http/cookies.js';
import {
  Client,
  CookieEndpoint,
  CurrentAuth,
  Public,
  RateLimit,
} from '../../../platform/http/decorators.js';
import { ZodPipe } from '../../../platform/http/zod.pipe.js';
import { SessionsService, type IssuedSession } from '../../sessions/index.js';
import { AuthService } from '../application/auth.service.js';

const refreshTokenOf = (request: Request): string | undefined => {
  const value = (request.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE];
  return typeof value === 'string' ? value : undefined;
};

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(RefreshCookie) private readonly cookie: RefreshCookie,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  @Post('register')
  @Public()
  @RateLimit({ limit: 5, windowSeconds: 3600, by: 'ip' })
  register(@Body(new ZodPipe(registerSchema)) body: RegisterInput, @Client() client: ClientInfo) {
    return this.auth.register(body, client);
  }

  @Post('login')
  @HttpCode(200)
  @Public()
  @CookieEndpoint()
  @RateLimit(
    { limit: 30, windowSeconds: 60, by: 'ip' },
    { limit: 5, windowSeconds: 60, by: 'ip+email' },
    { limit: 30, windowSeconds: 3600, by: 'email' },
  )
  async login(
    @Body(new ZodPipe(loginSchema)) body: LoginInput,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponse> {
    const outcome = await this.auth.login(body, client);
    if (outcome.status === '2fa_required') return outcome;
    return { status: 'authenticated', ...this.deliver(response, outcome.session) };
  }

  // The per-challenge and per-user code limits are enforced persistently by the service.
  @Post('2fa/verify')
  @HttpCode(200)
  @Public()
  @CookieEndpoint()
  @RateLimit({ limit: 30, windowSeconds: 60, by: 'ip' })
  async verify(
    @Body(new ZodPipe(verifyTwoFactorSchema)) body: VerifyTwoFactorInput,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Tokens> {
    return this.deliver(response, await this.auth.verifyTwoFactor(body, client));
  }

  @Post('refresh')
  @HttpCode(200)
  @Public()
  @CookieEndpoint()
  @RateLimit({ limit: 30, windowSeconds: 60, by: 'ip' })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Tokens> {
    return this.deliver(response, await this.sessions.refresh(refreshTokenOf(request)));
  }

  @Post('logout')
  @HttpCode(204)
  @Public()
  @CookieEndpoint()
  @RateLimit({ limit: 30, windowSeconds: 60, by: 'ip' })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.sessions.endByRefreshToken(refreshTokenOf(request));
    this.cookie.clear(response);
  }

  @Post('logout-others')
  @HttpCode(200)
  @RateLimit({ limit: 10, windowSeconds: 60, by: 'user' })
  async logoutOthers(@CurrentAuth() auth: AuthContext) {
    return { revokedCount: await this.sessions.logoutOthers(auth) };
  }

  @Post('reauthenticate')
  @HttpCode(200)
  @RateLimit({ limit: 5, windowSeconds: 900, by: 'user' })
  async reauthenticate(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(reauthenticateSchema)) body: ReauthenticateInput,
  ) {
    return { reauthenticatedUntil: (await this.auth.reauthenticate(auth, body)).toISOString() };
  }

  private deliver(response: Response, session: IssuedSession): Tokens {
    this.cookie.set(response, session.refreshToken, session.refreshExpiresAt, this.clock.now());
    return session.tokens;
  }
}
