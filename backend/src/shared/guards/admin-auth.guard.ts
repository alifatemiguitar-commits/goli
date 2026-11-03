import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * AdminAuthGuard — فقط سوپرادمین‌های پلتفرم
 * توکن ادمین در claim.type = 'platform_admin' باید باشد.
 */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const auth = req.headers['authorization'] as string | undefined;
    if (!auth || !auth.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'AUTH_UNAUTHORIZED',
        message_fa: 'دسترسی غیرمجاز',
      });
    }

    const token = auth.slice(7);
    try {
      const payload = await this.jwt.verifyAsync(token, {
        secret: process.env.JWT_ACCESS_SECRET,
      });

      if (payload.type !== 'platform_admin') {
        throw new UnauthorizedException({
          code: 'AUTH_FORBIDDEN',
          message_fa: 'دسترسی غیرمجاز',
        });
      }

      // بررسی وضعیت ادمین در دیتابیس
      const admin = await this.prisma.platformAdmin.findUnique({
        where: { id: payload.sub },
        select: { status: true },
      });
      if (!admin || admin.status !== 'active') {
        throw new UnauthorizedException({
          code: 'AUTH_FORBIDDEN',
          message_fa: 'حساب مدیر غیرفعال است',
        });
      }

      req.admin = { id: payload.sub, email: payload.email };
      return true;
    } catch (e) {
      if (e instanceof UnauthorizedException) throw e;
      throw new UnauthorizedException({
        code: 'AUTH_TOKEN_INVALID',
        message_fa: 'نشست نامعتبر است',
      });
    }
  }
}
