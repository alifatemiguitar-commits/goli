import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

/**
 * فرمت یکدست خطاها:
 * { success:false, error:{ code, message, details } }
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'خطای داخلی سرور';
    let details: unknown = undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse() as any;

      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        code = body.code || this.defaultCode(status);
        message =
          body.message_fa ||
          (Array.isArray(body.message) ? body.message.join('، ') : body.message) ||
          message;
        details = body.details;
      }

      if (status === HttpStatus.BAD_REQUEST && !body?.code) {
        code = 'VALIDATION_ERROR';
      }
    } else {
      // خطاهای غیرمنتظره را لاگ می‌کنیم ولی جزئیات را لو نمی‌دهیم
      // eslint-disable-next-line no-console
      console.error(exception);
    }

    res.status(status).json({
      success: false,
      error: { code, message, details },
    });
  }

  private defaultCode(status: number): string {
    switch (status) {
      case 400: return 'VALIDATION_ERROR';
      case 401: return 'AUTH_UNAUTHORIZED';
      case 403: return 'AUTH_FORBIDDEN';
      case 404: return 'RESOURCE_NOT_FOUND';
      case 409: return 'RESOURCE_CONFLICT';
      case 422: return 'BUSINESS_RULE_VIOLATION';
      case 429: return 'RATE_LIMITED';
      default: return 'INTERNAL_ERROR';
    }
  }
}
