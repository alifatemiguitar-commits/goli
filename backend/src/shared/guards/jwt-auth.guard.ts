import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from '../decorators/auth.decorators';

/**
 * لایه 1: احراز هویت JWT
 * - اگر endpoint با @Public مشخص شده باشد، عبور می‌کند
 * - در غیر این صورت access token را اعتبارسنجی کرده و req.user را می‌سازد
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest();
    const auth = req.headers['authorization'] as string | undefined;
    if (!auth || !auth.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'AUTH_UNAUTHORIZED',
        message_fa: 'ابتدا وارد حساب کاربری شوید',
      });
    }

    const token = auth.slice(7);
    try {
      const payload = await this.jwt.verifyAsync(token, {
        secret: process.env.JWT_ACCESS_SECRET,
      });
      req.user = {
        userId: payload.sub,
        tenantId: payload.tid,
        isOwner: !!payload.own,
        email: payload.email ?? null,
        mobile: payload.mobile ?? null,
      };
      return true;
    } catch {
      throw new UnauthorizedException({
        code: 'AUTH_TOKEN_INVALID',
        message_fa: 'نشست شما نامعتبر یا منقضی شده است',
      });
    }
  }
}
