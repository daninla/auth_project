import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Inject,
  Logger,
} from '@nestjs/common';
import type { ErrorCode, ErrorEnvelope } from '@auth/contracts';
import type { Response } from 'express';
import { AppError } from '../../common/app-error.js';
import { RefreshCookie } from './cookies.js';
import type { AppRequest } from './decorators.js';

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  RESET_TOKEN_INVALID: 400,
  PASSWORD_UNCHANGED: 400,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  INVALID_CODE: 401,
  CHALLENGE_INVALID: 401,
  REFRESH_INVALID: 401,
  CSRF_REJECTED: 403,
  REAUTH_REQUIRED: 403,
  SESSION_NOT_FOUND: 404,
  NOT_FOUND: 404,
  EMAIL_TAKEN: 409,
  TWO_FACTOR_ALREADY_ENABLED: 409,
  TWO_FACTOR_NOT_ENABLED: 409,
  SETUP_NOT_PENDING: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Http');

  constructor(@Inject(RefreshCookie) private readonly cookie: RefreshCookie) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<AppRequest>();
    // Framework errors (unknown route, malformed or oversized body) keep their status.
    const framework =
      exception instanceof HttpException ? exception.getStatus() : bodyParserStatus(exception);
    const error = this.normalize(exception, framework, request.requestId);
    let status = error.options.confirmation ? 403 : STATUS[error.code];
    if (error.code === 'VALIDATION_ERROR' && framework) status = framework;

    if (error.options.endsSession) this.cookie.clear(response);
    if (error.options.retryAfterSeconds)
      response.setHeader('Retry-After', error.options.retryAfterSeconds);
    const body: ErrorEnvelope = {
      error: {
        code: error.code,
        message: error.message,
        ...(error.options.details && { details: error.options.details }),
        requestId: request.requestId ?? '',
      },
    };
    response.status(status).json(body);
  }

  private normalize(exception: unknown, status?: number, requestId?: string): AppError {
    if (exception instanceof AppError) return exception;
    if (status === 404) return new AppError('NOT_FOUND');
    if (status && status < 500) return new AppError('VALIDATION_ERROR');
    // Name and stack only: messages of database errors can echo query values.
    const known = exception instanceof Error ? exception : new Error('non-error thrown');
    const frames = known.stack
      ?.split('\n')
      .filter((line) => line.trimStart().startsWith('at '))
      .join('\n');
    this.logger.error(`Unhandled ${known.name} requestId=${requestId ?? ''}\n${frames ?? ''}`);
    return new AppError('INTERNAL_ERROR');
  }
}

function bodyParserStatus(exception: unknown): number | undefined {
  const status = (exception as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : undefined;
}
