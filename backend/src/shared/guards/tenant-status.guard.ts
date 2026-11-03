import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import {
  IS_PUBLIC_KEY,
  TENANT_STATUSES_KEY,
} from '../decorators/auth.decorators';

/**
 * لایه 2: بررسی وضعیت tenant
 * پیش‌فرض فقط trialing / active / past_due اجازه ورود به business endpointها را دارند.
 * (past_due فقط برای billing آزاد است — آن را SubscriptionGuard دقیق‌تر کنترل می‌کند)
 */
@Injectable()
export class TenantStatusGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest();
    const user = req.user;
    if (!user?.tenantId) return true;

    const allowed = this.reflector.getAllAndOverride<string[]>(
      TENANT_STATUSES_KEY,
      [ctx.getHandler(), ctx.getClass()],
    ) ?? ['trialing', 'active', 'past_due'];

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { status: true, deleted_at: true },
    });

    if (!tenant || tenant.deleted_at) {
      throw new ForbiddenException({
        code: 'TENANT_NOT_FOUND',
        message_fa: 'حساب سازمانی یافت نشد',
      });
    }

    if (tenant.status === 'suspended') {
      throw new ForbiddenException({
        code: 'TENANT_SUSPENDED',
        message_fa: 'این حساب تعلیق شده است. با پشتیبانی تماس بگیرید.',
      });
    }

    if (tenant.status === 'closed') {
      throw new ForbiddenException({
        code: 'TENANT_CLOSED',
        message_fa: 'این حساب بسته شده است.',
      });
    }

    if (!allowed.includes(tenant.status)) {
      throw new ForbiddenException({
        code: 'TENANT_STATUS_NOT_ALLOWED',
        message_fa: 'وضعیت حساب اجازهٔ این عملیات را نمی‌دهد',
      });
    }

    req.tenantStatus = tenant.status;
    return true;
  }
}
