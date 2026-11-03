import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import { IS_PUBLIC_KEY, PERMISSIONS_KEY } from '../decorators/auth.decorators';

/**
 * لایه 5: بررسی Permission کاربر
 * منطق ترکیب:
 *  1) اگر کاربر owner است → همه permissionها
 *  2) اجتماع permissionهای نقش‌های کاربر
 *  3) اعمال overrideهای user_permissions:
 *     - deny همیشه غلبه دارد
 *     - allow حتی بدون نقش هم دسترسی می‌دهد
 */
@Injectable()
export class PermissionGuard implements CanActivate {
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

    const required = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (!required || required.length === 0) return true;

    const req = ctx.switchToHttp().getRequest();
    const user = req.user;
    if (!user?.userId) return true;

    if (user.isOwner) return true;

    const effective = await this.getEffectivePermissions(user.userId);

    const missing = required.filter((p) => !effective.has(p));
    if (missing.length > 0) {
      throw new ForbiddenException({
        code: 'AUTH_FORBIDDEN',
        message_fa: 'شما اجازهٔ انجام این عملیات را ندارید',
        details: { missing },
      });
    }

    req.effectivePermissions = effective;
    return true;
  }

  async getEffectivePermissions(userId: string): Promise<Set<string>> {
    // permissionهای نقش‌ها
    const rolePerms = await this.prisma.$queryRaw<{ key: string }[]>`
      SELECT DISTINCT p.key
      FROM user_roles ur
      JOIN role_permissions rp ON rp.role_id = ur.role_id
      JOIN permissions p ON p.id = rp.permission_id
      WHERE ur.user_id = ${userId}::uuid
    `;

    const effective = new Set(rolePerms.map((r) => r.key));

    // overrideهای مستقیم کاربر
    const overrides = await this.prisma.$queryRaw<
      { key: string; effect: string }[]
    >`
      SELECT p.key, up.effect
      FROM user_permissions up
      JOIN permissions p ON p.id = up.permission_id
      WHERE up.user_id = ${userId}::uuid
    `;

    for (const o of overrides) {
      if (o.effect === 'deny') effective.delete(o.key);
      else effective.add(o.key);
    }

    return effective;
  }
}
