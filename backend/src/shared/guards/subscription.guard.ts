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
  SUBSCRIPTION_STATUSES_KEY,
} from '../decorators/auth.decorators';

/**
 * لایه 3: بررسی اشتراک
 * پیش‌فرض فقط اشتراک trialing یا active اجازهٔ استفاده از ماژول‌های عملیاتی را دارد.
 * endpointهای billing با @AllowSubscriptionStatuses('trialing','active','past_due','expired')
 * باز می‌مانند.
 */
@Injectable()
export class SubscriptionGuard implements CanActivate {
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
      SUBSCRIPTION_STATUSES_KEY,
      [ctx.getHandler(), ctx.getClass()],
    ) ?? ['trialing', 'active'];

    const now = new Date();
    const subscription = await this.prisma.subscription.findFirst({
      where: {
        tenant_id: user.tenantId,
        status: { in: ['trialing', 'active', 'past_due', 'expired'] },
      },
      orderBy: { created_at: 'desc' },
      select: {
        status: true,
        ends_at: true,
        trial_ends_at: true,
      },
    });

    if (!subscription) {
      throw new ForbiddenException({
        code: 'SUBSCRIPTION_NOT_FOUND',
        message_fa: 'اشتراک فعالی برای این حساب یافت نشد',
      });
    }

    // انقضای trial / اشتراک را لحظه‌ای ارزیابی می‌کنیم
    let effectiveStatus: string = subscription.status;
    if (
      subscription.status === 'trialing' &&
      subscription.trial_ends_at &&
      subscription.trial_ends_at < now
    ) {
      effectiveStatus = 'expired';
    }
    if (
      subscription.status === 'active' &&
      subscription.ends_at &&
      subscription.ends_at < now
    ) {
      effectiveStatus = 'past_due';
    }

    if (!allowed.includes(effectiveStatus)) {
      throw new ForbiddenException({
        code: 'SUBSCRIPTION_EXPIRED',
        message_fa:
          'دورهٔ استفاده شما به پایان رسیده است. برای ادامه، پلن خود را تمدید کنید.',
        details: { subscriptionStatus: effectiveStatus },
      });
    }

    req.subscriptionStatus = effectiveStatus;
    return true;
  }
}
