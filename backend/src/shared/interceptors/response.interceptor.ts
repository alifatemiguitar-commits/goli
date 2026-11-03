import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { map, Observable } from 'rxjs';

/**
 * پاسخ موفق یکدست:
 * { success:true, data, meta?, message? }
 */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map((payload) => {
        // اگر کنترلر خودش envelope برگرداند، دوباره wrap نمی‌کنیم
        if (payload && typeof payload === 'object' && 'success' in payload) {
          return payload;
        }
        const message = this.reflector.get<string>(
          'response_message',
          ctx.getHandler(),
        );
        return {
          success: true,
          data: payload ?? null,
          message: message ?? null,
        };
      }),
    );
  }
}
