import { Controller, Delete, Get, HttpCode, Inject, Param, Query, Res } from '@nestjs/common';
import { listSessionsQuerySchema, sessionIdSchema, type ListSessionsQuery } from '@auth/contracts';
import type { Response } from 'express';
import type { AuthContext } from '../../../common/request-context.js';
import { RefreshCookie } from '../../../platform/http/cookies.js';
import { CookieEndpoint, CurrentAuth, RateLimit } from '../../../platform/http/decorators.js';
import { ZodPipe } from '../../../platform/http/zod.pipe.js';
import { SessionsService } from '../application/sessions.service.js';

@Controller('sessions')
export class SessionsController {
  constructor(
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(RefreshCookie) private readonly cookie: RefreshCookie,
  ) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodPipe(listSessionsQuerySchema)) query: ListSessionsQuery,
  ) {
    return this.sessions.list(auth, query);
  }

  @Delete(':sessionId')
  @HttpCode(204)
  @CookieEndpoint()
  @RateLimit({ limit: 30, windowSeconds: 60, by: 'user' })
  async revoke(
    @CurrentAuth() auth: AuthContext,
    @Param('sessionId', new ZodPipe(sessionIdSchema)) sessionId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.sessions.revokeOne(auth, sessionId);
    if (sessionId === auth.sessionId) this.cookie.clear(response);
  }
}
