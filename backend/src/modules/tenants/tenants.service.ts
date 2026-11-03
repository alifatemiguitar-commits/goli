import { Injectable, NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';

@Injectable()
export class TenantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly features: FeatureFlagsService,
  ) {}

  async list(input: { page: number; pageSize: number; status?: string; q?: string }) {
    const { page, pageSize, status, q } = input;
    const where: any = { deleted_at: null };
    if (status) where.status = status;
    if (q) {
      where.OR = [
        { store_name: { contains: q, mode: 'insensitive' } },
        { owner_name: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.tenant.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          subscriptions: {
            where: { status: { in: ['trialing', 'active'] } },
            orderBy: { created_at: 'desc' },
            take: 1,
            include: { plan: true },
          },
        },
      }),
      this.prisma.tenant.count({ where }),
    ]);

    return {
      items: rows.map((t) => ({
        id: t.id,
        slug: t.slug,
        storeName: t.store_name,
        ownerName: t.owner_name,
        status: t.status,
        trialEndsAt: t.trial_ends_at,
        createdAt: t.created_at,
        plan: t.subscriptions[0]
          ? {
              code: t.subscriptions[0].plan.code,
              name: t.subscriptions[0].plan.name,
              status: t.subscriptions[0].status,
              endsAt: t.subscriptions[0].ends_at,
              trialEndsAt: t.subscriptions[0].trial_ends_at,
            }
          : null,
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async detail(id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      include: {
        profile: true,
        settings: true,
        subscriptions: {
          orderBy: { created_at: 'desc' },
          take: 5,
          include: { plan: true, billing_invoices: { take: 5, orderBy: { created_at: 'desc' } } },
        },
        users: {
          where: { deleted_at: null },
          select: {
            id: true, display_name: true, email: true, mobile: true,
            status: true, is_owner: true, last_login_at: true,
          },
        },
        feature_overrides: true,
        payments: { orderBy: { created_at: 'desc' }, take: 10 },
        _count: {
          select: {
            users: true,
            sale_invoices: true,
            customers: true,
            products: true,
          },
        },
      },
    });
    if (!tenant) throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'فروشگاه یافت نشد' });
    return tenant;
  }

  async suspend(id: string, reason?: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id } });
    if (!tenant) throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'فروشگاه یافت نشد' });

    await this.prisma.$transaction([
      this.prisma.tenant.update({
        where: { id },
        data: { status: 'suspended', suspended_at: new Date() },
      }),
      // باطل کردن همه نشست‌های این tenant
      this.prisma.authSession.updateMany({
        where: { tenant_id: id, revoked_at: null },
        data: { revoked_at: new Date() },
      }),
      this.prisma.auditLog.create({
        data: {
          tenant_id: id,
          action: 'tenant.suspended',
          entity_type: 'tenant',
          entity_id: id,
          after_json: { reason },
        },
      }),
    ]);
    return { ok: true };
  }

  async activate(id: string) {
    await this.prisma.$transaction([
      this.prisma.tenant.update({
        where: { id },
        data: { status: 'active', activated_at: new Date(), suspended_at: null },
      }),
      this.prisma.auditLog.create({
        data: {
          tenant_id: id,
          action: 'tenant.activated',
          entity_type: 'tenant',
          entity_id: id,
        },
      }),
    ]);
    return { ok: true };
  }

  async getFeatures(tenantId: string) {
    const all = await this.features.resolveAll(tenantId);
    return { tenantId, features: all };
  }

  async setFeatures(
    tenantId: string,
    items: { key: string; isEnabled: boolean; value?: string }[],
  ) {
    for (const item of items) {
      await this.prisma.tenantFeatureOverride.upsert({
        where: { tenant_id_feature_key: { tenant_id: tenantId, feature_key: item.key } },
        update: { is_enabled: item.isEnabled, feature_value: item.value ?? null },
        create: {
          tenant_id: tenantId,
          feature_key: item.key,
          is_enabled: item.isEnabled,
          feature_value: item.value ?? null,
        },
      });
    }
    return { ok: true };
  }

  async impersonate(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'فروشگاه یافت نشد' });

    const owner = await this.prisma.user.findFirst({
      where: { tenant_id: tenantId, is_owner: true, status: 'active', deleted_at: null },
    });
    if (!owner) throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'مالک فروشگاه یافت نشد' });

    // توکن موقت impersonation
    const token = await this.jwt.signAsync(
      {
        sub: owner.id,
        tid: tenantId,
        own: true,
        impersonated: true,
      },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '30m' },
    );

    await this.prisma.impersonationLog.create({
      data: {
        tenant_id: tenantId,
        target_user_id: owner.id,
        started_at: new Date(),
      },
    });

    return { impersonationToken: token, targetTenantId: tenantId };
  }
}
