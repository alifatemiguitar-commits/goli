import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FEATURES_KEY, IS_PUBLIC_KEY } from '../decorators/auth.decorators';
import { FeatureFlagsService } from '../../modules/feature-flags/feature-flags.service';

/**
 * لایه 4: بررسی Feature Gate
 * اگر فیچری برای tenant خاموش باشد (حتی owner) با 403 رد می‌شود.
 */
@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(
    private readonly features: FeatureFlagsService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const required = this.reflector.getAllAndOverride<string[]>(
      FEATURES_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (!required || required.length === 0) return true;

    const req = ctx.switchToHttp().getRequest();
    const user = req.user;
    if (!user?.tenantId) return true;

    for (const featureKey of required) {
      const resolved = await this.features.resolve(user.tenantId, featureKey);
      if (resolved === 'false' || resolved === null) {
        throw new ForbiddenException({
          code: 'FEATURE_DISABLED',
          message_fa: 'این قابلیت در پلن فعلی شما فعال نیست',
          details: { feature: featureKey },
        });
      }
    }

    return true;
  }
}
