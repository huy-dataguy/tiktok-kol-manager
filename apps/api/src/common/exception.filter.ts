import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppError } from './errors';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<{
      status: (code: number) => { send: (body: unknown) => void };
      sent?: boolean;
    }>();
    if (reply?.sent) return;

    const requestId = randomUUID();
    let status = 500;
    let code = 'INTERNAL_ERROR';
    let message = 'Lỗi hệ thống';
    let details: unknown;

    if (exception instanceof AppError) {
      status = exception.status;
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const value = body as Record<string, unknown>;
        message = String(value.message ?? exception.message);
        details = value.details;
        if (typeof value.code === 'string') code = value.code;
      }
      code = code === 'INTERNAL_ERROR' ? `HTTP_${status}` : code;
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
    }

    reply.status(status).send({
      error: { code, message, details, requestId },
    });
  }
}
