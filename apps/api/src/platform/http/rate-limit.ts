import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppError } from '../../common/app-error.js';
import { Clock } from '../../common/clock.js';
import { AppConfig } from '../config/config.js';
import { RATE_LIMIT_KEY, type AppRequest, type RateRule } from './decorators.js';

const DEFAULT_PER_MINUTE = 100;
const SWEEP_THRESHOLD = 10_000;
const MAX_WINDOWS = 100_000;

/** A single IPv6 client usually controls a whole /64, so that is what gets counted. */
export function addressKey(ip: string): string {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head = '', tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const zeros = tail === undefined ? [] : Array<string>(8 - left.length - right.length).fill('0');
  return [...left, ...zeros, ...right].slice(0, 4).join(':');
}

/** Fixed-window counters in memory: valid for a single API instance only. */
@Injectable()
export class RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  constructor(
    @Inject(Clock) private readonly clock: Clock,
    @Inject(AppConfig) private readonly config: AppConfig,
  ) {}

  consume(key: string, limit: number, windowSeconds: number): void {
    const now = this.clock.now().getTime();
    if (this.windows.size > SWEEP_THRESHOLD) this.sweep(now);
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + windowSeconds * 1000 };
      this.windows.set(key, window);
      // Oldest first: memory stays bounded even under a flood of distinct keys.
      if (this.windows.size > MAX_WINDOWS) this.windows.delete(this.windows.keys().next().value!);
    }
    window.count += 1;
    if (window.count > limit * this.config.env.RATE_LIMIT_MULTIPLIER) {
      throw new AppError('RATE_LIMITED', {
        retryAfterSeconds: Math.ceil((window.resetAt - now) / 1000),
      });
    }
  }

  private sweep(now: number): void {
    for (const [key, window] of this.windows) if (window.resetAt <= now) this.windows.delete(key);
  }
}

function emailOf(request: AppRequest): string {
  const email = (request.body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : '';
}

abstract class BaseRateGuard implements CanActivate {
  constructor(
    protected readonly limiter: RateLimiter,
    protected readonly reflector: Reflector,
  ) {}

  abstract canActivate(context: ExecutionContext): boolean;

  protected apply(context: ExecutionContext, wanted: (rule: RateRule) => boolean): void {
    const request = context.switchToHttp().getRequest<AppRequest>();
    const rules =
      this.reflector.get<RateRule[] | undefined>(RATE_LIMIT_KEY, context.getHandler()) ?? [];
    const route = `${context.getClass().name}.${context.getHandler().name}`;
    for (const rule of rules.filter(wanted)) {
      const ip = addressKey(request.ip ?? '');
      const subject = {
        ip,
        user: request.auth?.userId ?? '',
        email: emailOf(request),
        'ip+email': `${ip}|${emailOf(request)}`,
      }[rule.by];
      this.limiter.consume(
        `${route}|${rule.by}|${rule.windowSeconds}|${subject}`,
        rule.limit,
        rule.windowSeconds,
      );
    }
  }
}

/** Runs before authentication: the global per-IP limit and all anonymous rules. */
@Injectable()
export class AnonymousRateGuard extends BaseRateGuard {
  constructor(@Inject(RateLimiter) limiter: RateLimiter, @Inject(Reflector) reflector: Reflector) {
    super(limiter, reflector);
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AppRequest>();
    this.limiter.consume(`all|${addressKey(request.ip ?? '')}`, DEFAULT_PER_MINUTE, 60);
    this.apply(context, (rule) => rule.by !== 'user');
    return true;
  }
}

/** Runs after authentication: per-user rules. */
@Injectable()
export class UserRateGuard extends BaseRateGuard {
  constructor(@Inject(RateLimiter) limiter: RateLimiter, @Inject(Reflector) reflector: Reflector) {
    super(limiter, reflector);
  }

  canActivate(context: ExecutionContext): boolean {
    this.apply(context, (rule) => rule.by === 'user');
    return true;
  }
}
