import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Feature Resolution Service
 * ترتیب تقدم:
 *  1) tenant_feature_overrides (دستی سوپرادمین) — اگر منقضی نشده باشد
 *  2) subscription_items (snapshot اشتراک فعال)
 *  3) plan_features (فیچرهای پلن فعلی)
 *  4) null یعنی فیچر تعریف نشده → به معنی خاموش است
 */
@Injectable()
export class FeatureFlagsService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(tenantId: string, featureKey: string): Promise<string | null> {
    const now = new Date();

    // 1) override دستی
    const override = await this.prisma.tenantFeatureOverride.findFirst({
      where: {
        tenant_id: tenantId,
        feature_key: featureKey,
        OR: [{ expires_at: null }, { expires_at: { gt: now } }],
      },
    });
    if (override) {
      if (!override.is_enabled) return 'false';
      return override.feature_value ?? 'true';
    }

    // 2) اشتراک جاری (آخرین trialing/active)
    const subscription = await this.prisma.subscription.findFirst({
      where: {
        tenant_id: tenantId,
        status: { in: ['trialing', 'active'] },
      },
      orderBy: { created_at: 'desc' },
      select: { id: true, plan_id: true },
    });
    if (!subscription) return null;

    // 2a) snapshot اشتراک
    const item = await this.prisma.subscriptionItem.findFirst({
      where: { subscription_id: subscription.id, feature_key: featureKey },
    });
    if (item) return item.resolved_value;

    // 3) فیچر پلن
    const planFeature = await this.prisma.planFeature.findFirst({
      where: { plan_id: subscription.plan_id, feature_key: featureKey },
    });
    return planFeature?.feature_value ?? null;
  }

  async resolveAll(tenantId: string): Promise<Record<string, string>> {
    const now = new Date();

    const subscription = await this.prisma.subscription.findFirst({
      where: {
        tenant_id: tenantId,
        status: { in: ['trialing', 'active'] },
      },
      orderBy: { created_at: 'desc' },
      include: {
        items: true,
        plan: { include: { plan_features: true } },
      },
    });

    const result: Record<string, string> = {};

    if (subscription) {
      for (const pf of subscription.plan.plan_features) {
        result[pf.feature_key] = pf.feature_value;
      }
      for (const item of subscription.items) {
        result[item.feature_key] = item.resolved_value;
      }
    }

    const overrides = await this.prisma.tenantFeatureOverride.findMany({
      where: {
        tenant_id: tenantId,
        OR: [{ expires_at: null }, { expires_at: { gt: now } }],
      },
    });
    for (const o of overrides) {
      result[o.feature_key] = o.is_enabled
        ? (o.feature_value ?? 'true')
        : 'false';
    }

    return result;
  }

  async resolveNumericLimit(
    tenantId: string,
    limitKey: string,
  ): Promise<number> {
    const value = await this.resolve(tenantId, limitKey);
    if (value === null) return 0;
    const n = parseInt(value, 10);
    return Number.isNaN(n) ? 0 : n; // -1 = نامحدود
  }
}
