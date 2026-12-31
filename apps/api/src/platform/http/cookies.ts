import type { CookieOptions, Response } from 'express';
import type { AppConfig } from '../config/config.js';

export const REFRESH_COOKIE = 'refresh_token';
const COOKIE_PATH = '/api/v1/auth';

export class RefreshCookie {
  constructor(private readonly config: AppConfig) {}

  set(response: Response, token: string, expiresAt: Date, now: Date): void {
    response.cookie(REFRESH_COOKIE, token, {
      ...this.base(),
      maxAge: Math.max(0, expiresAt.getTime() - now.getTime()),
    });
  }

  clear(response: Response): void {
    response.clearCookie(REFRESH_COOKIE, this.base());
  }

  private base(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'strict',
      secure: this.config.secureCookies,
      path: COOKIE_PATH,
    };
  }
}
