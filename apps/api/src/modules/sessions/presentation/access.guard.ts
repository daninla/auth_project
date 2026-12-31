import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppError } from '../../../common/app-error.js';
import { PUBLIC_KEY, type AppRequest } from '../../../platform/http/decorators.js';
import { SessionsService } from '../application/sessions.service.js';

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AppRequest>();
    const [scheme, token] = request.get('authorization')?.split(' ') ?? [];
    const auth = scheme === 'Bearer' && token ? await this.sessions.authenticate(token) : null;
    if (!auth) throw new AppError('UNAUTHENTICATED');
    request.auth = auth;
    return true;
  }
}
