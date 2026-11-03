import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { IS_PUBLIC_KEY } from '../decorators/auth.decorators';
import { Reflector } from '@nestjs/core';

/**
 * لایه 6: محدودیت دامنه داده (Data Scope)
 * این guard خروجی را رد نمی‌کند؛ فقط روی request scope می‌گذارد تا
 * serviceها هنگام query گرفتن آن را اعمال کنند:
 *   req.dataScope = { salesOwnOnly: boolean, salesTodayOnly: boolean }
 */
@Injectable()
export class DataScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest();
    const perms: Set<string> = req.effectivePermissions ?? new Set<string>();

    // owner یا کسی که effectivePermissions محاسبه نشده (owner bypass)
    if (req.user?.isOwner) {
      req.dataScope = { salesOwnOnly: false, salesTodayOnly: false };
      return true;
    }

    req.dataScope = {
      salesOwnOnly: perms.has('sale.scopeOwn'),
      salesTodayOnly: perms.has('sale.scopeToday'),
    };
    return true;
  }
}
