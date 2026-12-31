import { z } from 'zod';

const integer = (fallback: number, min: number) =>
  z.coerce.number().int().min(min).default(fallback);

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: integer(3100, 0),
    DATABASE_URL: z.url(),
    WEB_ORIGIN: z.string().min(1),
    CORS_ORIGINS: z.string().default(''),
    JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    JWT_ISSUER: z.string().default('auth-api'),
    JWT_AUDIENCE: z.string().default('auth-web'),
    TOTP_ENCRYPTION_KEYS: z.string().transform((value, ctx) => {
      try {
        const keys = z
          .record(z.string().regex(/^[A-Za-z0-9_-]+$/), z.base64())
          .parse(JSON.parse(value));
        const decoded = new Map(
          Object.entries(keys).map(([id, key]) => [id, Buffer.from(key, 'base64')]),
        );
        if ([...decoded.values()].every((key) => key.length === 32)) return decoded;
      } catch {
        // reported below without echoing the value
      }
      ctx.addIssue({ code: 'custom', message: 'must be a JSON object of base64 32-byte keys' });
      return z.NEVER;
    }),
    TOTP_ACTIVE_KEY_ID: z.string().min(1),
    TOTP_ISSUER: z.string().default('Secure Auth'),
    PASSWORD_RESET_DELIVERY: z.enum(['file', 'none']).default('none'),
    DEV_OUTBOX_DIR: z.string().default('.dev-outbox'),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).optional(),
    ARGON2_MEMORY_KIB: integer(19456, 19456),
    ARGON2_TIME_COST: integer(2, 2),
    ARGON2_PARALLELISM: integer(1, 1),
    ACCESS_TOKEN_TTL_SECONDS: integer(600, 1),
    SESSION_IDLE_TTL_SECONDS: integer(7 * 86400, 1),
    SESSION_ABSOLUTE_TTL_SECONDS: integer(30 * 86400, 1),
    CHALLENGE_TTL_SECONDS: integer(300, 1),
    RESET_TOKEN_TTL_SECONDS: integer(1800, 1),
    TOTP_SETUP_TTL_SECONDS: integer(600, 1),
    REAUTH_TTL_SECONDS: integer(300, 1),
    SESSION_RETENTION_DAYS: integer(90, 1),
    /** Raises all rate limits for local test runs; must stay 1 in production. */
    RATE_LIMIT_MULTIPLIER: integer(1, 1),
  })
  .superRefine((env, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (!env.TOTP_ENCRYPTION_KEYS.has(env.TOTP_ACTIVE_KEY_ID)) {
      issue('TOTP_ACTIVE_KEY_ID', 'is not present in TOTP_ENCRYPTION_KEYS');
    }
    if (env.NODE_ENV !== 'production') return;
    if (env.PASSWORD_RESET_DELIVERY === 'file')
      issue('PASSWORD_RESET_DELIVERY', 'file delivery is for development only');
    if (env.TRUST_PROXY_HOPS === undefined)
      issue('TRUST_PROXY_HOPS', 'must be set explicitly in production');
    if (env.RATE_LIMIT_MULTIPLIER !== 1) issue('RATE_LIMIT_MULTIPLIER', 'must be 1 in production');
  });

const origins = (value: string) =>
  value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => new URL(origin).origin);

export class AppConfig {
  private constructor(
    readonly env: z.output<typeof schema>,
    readonly webOrigins: string[],
    readonly corsOrigins: string[],
  ) {}

  static load(source: NodeJS.ProcessEnv): AppConfig {
    const parsed = schema.safeParse(source);
    if (!parsed.success) {
      const problems = parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      throw new Error(`Invalid configuration: ${problems}`);
    }
    const env = parsed.data;
    return new AppConfig(env, origins(env.WEB_ORIGIN), origins(env.CORS_ORIGINS));
  }

  /** Secure unless explicitly running locally. */
  get secureCookies(): boolean {
    return this.env.NODE_ENV === 'production';
  }
}
