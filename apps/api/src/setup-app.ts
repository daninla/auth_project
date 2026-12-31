import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CSRF_HEADER } from '@auth/contracts';
import cookieParser from 'cookie-parser';
import type { NextFunction, Response } from 'express';
import helmet from 'helmet';
import type { AppConfig } from './platform/config/config.js';
import { requestIdStore } from './platform/logging/security-log.js';
import type { AppRequest } from './platform/http/decorators.js';

export const API_PREFIX = 'api/v1';

/** HTTP setup shared by the server and the integration tests. */
export function setupApp(app: NestExpressApplication, config: AppConfig): void {
  app.set('trust proxy', config.env.TRUST_PROXY_HOPS ?? 0);
  app.use((request: AppRequest, response: Response, next: NextFunction) => {
    request.requestId = randomUUID();
    response.setHeader('X-Request-Id', request.requestId);
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(helmet({ referrerPolicy: { policy: 'no-referrer' } }));
  // After the headers, so parse errors carry them too.
  app.useBodyParser('json', { limit: '16kb' });
  // After the parser: its stream callbacks would otherwise drop the async context.
  app.use((request: AppRequest, _response: Response, next: NextFunction) => {
    requestIdStore.run(request.requestId!, next);
  });
  app.use(cookieParser());
  if (config.corsOrigins.length > 0) {
    app.enableCors({
      origin: config.corsOrigins,
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', CSRF_HEADER],
    });
  }
  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();
}
