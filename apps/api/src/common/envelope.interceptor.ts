import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Observable, map } from 'rxjs';

@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const response = http.getResponse<{ sent?: boolean }>();
    const requestId = randomUUID();

    return next.handle().pipe(
      map((payload) => {
        if (response?.sent) return payload;
        if (payload && typeof payload === 'object' && 'data' in payload) {
          const record = payload as Record<string, unknown>;
          const meta = (record.meta ?? {}) as Record<string, unknown>;
          return { ...record, meta: { ...meta, requestId: meta.requestId ?? requestId } };
        }
        return { data: payload ?? null, meta: { requestId } };
      }),
    );
  }
}
