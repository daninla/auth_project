import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CSRF_HEADER, CSRF_HEADER_VALUE } from '@auth/contracts';
import { AppError } from '../../common/app-error.js';
import { AppConfig } from '../config/config.js';
import { COOKIE_ENDPOINT_KEY, type AppRequest } from './decorators.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    @Inject(AppConfig) private readonly config: AppConfig,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AppRequest>();
    if (SAFE_METHODS.has(request.method)) return true;

    const origin = request.get('origin');
    const allowed = [...this.config.webOrigins, ...this.config.corsOrigins];
    if (!origin || !allowed.includes(origin)) throw new AppError('CSRF_REJECTED');

    const usesCookie = this.reflector.getAllAndOverride<boolean>(COOKIE_ENDPOINT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (usesCookie && request.get(CSRF_HEADER) !== CSRF_HEADER_VALUE)
      throw new AppError('CSRF_REJECTED');
    return true;
  }
}
