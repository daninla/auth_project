import { jwtVerify, SignJWT } from 'jose';
import type { Clock } from '../../common/clock.js';
import { AccessTokenService, type AccessClaims } from '../../common/security/ports.js';

export class JwtAccessTokenService extends AccessTokenService {
  private readonly key: Uint8Array;

  constructor(
    private readonly options: {
      secret: string;
      issuer: string;
      audience: string;
      ttlSeconds: number;
    },
    private readonly clock: Clock,
  ) {
    super();
    this.key = new TextEncoder().encode(options.secret);
  }

  get ttlSeconds(): number {
    return this.options.ttlSeconds;
  }

  sign(claims: AccessClaims): Promise<string> {
    const issuedAt = Math.floor(this.clock.now().getTime() / 1000);
    return new SignJWT({ sid: claims.sessionId, ver: claims.version })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(claims.userId)
      .setIssuer(this.options.issuer)
      .setAudience(this.options.audience)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + this.options.ttlSeconds)
      .sign(this.key);
  }

  async verify(token: string): Promise<AccessClaims | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: ['HS256'],
        issuer: this.options.issuer,
        audience: this.options.audience,
        currentDate: this.clock.now(),
        requiredClaims: ['sub', 'sid', 'ver', 'exp'],
      });
      const { sub, sid, ver } = payload;
      if (typeof sub !== 'string' || typeof sid !== 'string' || typeof ver !== 'number')
        return null;
      return { userId: sub, sessionId: sid, version: ver };
    } catch {
      return null;
    }
  }
}
