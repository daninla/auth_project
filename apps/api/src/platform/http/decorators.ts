import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext, ClientInfo } from '../../common/request-context.js';

export type AppRequest = Request & { auth?: AuthContext; requestId?: string };

export const PUBLIC_KEY = 'auth:public';
/** Skips the access-token guard. */
export const Public = () => SetMetadata(PUBLIC_KEY, true);

export const COOKIE_ENDPOINT_KEY = 'auth:cookie';
/** The endpoint reads or writes the refresh cookie, so the CSRF header is mandatory. */
export const CookieEndpoint = () => SetMetadata(COOKIE_ENDPOINT_KEY, true);

export interface RateRule {
  limit: number;
  windowSeconds: number;
  by: 'ip' | 'user' | 'email' | 'ip+email';
}
export const RATE_LIMIT_KEY = 'auth:rate';
export const RateLimit = (...rules: RateRule[]) => SetMetadata(RATE_LIMIT_KEY, rules);

export const CurrentAuth = createParamDecorator(
  (_: unknown, context: ExecutionContext): AuthContext => {
    const { auth } = context.switchToHttp().getRequest<AppRequest>();
    if (!auth) throw new Error('CurrentAuth used on a public route');
    return auth;
  },
);

export const Client = createParamDecorator((_: unknown, context: ExecutionContext): ClientInfo => {
  const request = context.switchToHttp().getRequest<AppRequest>();
  return { ip: request.ip ?? null, userAgent: request.get('user-agent') ?? null };
});
