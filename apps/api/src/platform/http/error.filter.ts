import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Inject,
  Logger,
} from '@nestjs/common';
import type { ErrorEnvelope } from '@auth/contracts';
import type { Response } from 'express';
import { AppError } from '../../common/app-error.js';
import { RefreshCookie } from './cookies.js';
import type { AppRequest } from './decorators.js';

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Http');

  constructor(@Inject(RefreshCookie) private readonly cookie: RefreshCookie) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<AppRequest>();
    const error = this.normalize(exception, request.requestId);

    if (error.options.clearRefreshCookie) this.cookie.clear(response);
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
    response.status(error.status).json(body);
  }

  private normalize(exception: unknown, requestId?: string): AppError {
    if (exception instanceof AppError) return exception;
    // Framework errors (unknown route, malformed or oversized body) keep their status.
    const status =
      exception instanceof HttpException ? exception.getStatus() : bodyParserStatus(exception);
    if (status === 404) return new AppError('NOT_FOUND');
    if (status && status < 500) return new AppError('VALIDATION_ERROR', { status });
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
