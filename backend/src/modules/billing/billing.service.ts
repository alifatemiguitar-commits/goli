import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ZarinpalService } from './zarinpal.service';
import { randomInt } from 'crypto';

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly zarinpal: ZarinpalService,
  ) {}

  async listPlans() {
    const plans = await this.prisma.plan.findMany({
      where: { is_active: true, code: { not: 'trial' } },
      orderBy: { sort_order: 'asc' },
      include: { plan_features: true },
    });
    return plans.map((p) => ({
      code: p.code,
      name: p.name,
      billingPeriod: p.billing_period,
      priceAmount: Number(p.price_amount),
      currency: p.currency,
      features: Object.fromEntries(
        p.plan_features.map((f) => [f.feature_key, f.feature_value]),
      ),
    }));
  }

  async currentSubscription(tenantId: string) {
    const sub = await this.prisma.subscription.findFirst({
      where: {
        tenant_id: tenantId,
        status: { in: ['trialing', 'active', 'past_due'] },
      },
      orderBy: { created_at: 'desc' },
      include: { plan: true, items: true },
    });
    if (!sub) {
      throw new NotFoundException({
        code: 'SUBSCRIPTION_NOT_FOUND',
        message_fa: 'اشتراک فعالی یافت نشد',
      });
    }
    return {
      status: sub.status,
      planCode: sub.plan.code,
      planName: sub.plan.name,
      startedAt: sub.starts_at,
      endsAt: sub.ends_at,
      trialEndsAt: sub.trial_ends_at,
      features: Object.fromEntries(
        sub.items.map((i) => [i.feature_key, i.resolved_value]),
      ),
    };
  }

  // ------------------------------------------------------------
  // شروع خرید: ساخت invoice + payment + redirect به زرین‌پال
  // ------------------------------------------------------------
  async checkout(tenantId: string, planCode: string) {
    const plan = await this.prisma.plan.findFirst({
      where: { code: planCode, is_active: true },
      include: { plan_features: true },
    });
    if (!plan || plan.code === 'trial') {
      throw new BadRequestException({
        code: 'PLAN_INVALID',
        message_fa: 'پلن انتخاب‌شده معتبر نیست',
      });
    }

    // اشتراک جاری (اگر هست) — برای snapshot بعد از پرداخت استفاده می‌شود
    const existingSub = await this.prisma.subscription.findFirst({
      where: { tenant_id: tenantId },
      orderBy: { created_at: 'desc' },
    });

    const amount = Number(plan.price_amount);
    const invoiceNo = `INV-${Date.now()}-${randomInt(100, 999)}`;

    // اگر اشتراکی نبود، یک اشتراک pending-like با plan موردنظر می‌سازیم
    const subscription = existingSub
      ? existingSub
      : await this.prisma.subscription.create({
          data: {
            tenant_id: tenantId,
            plan_id: plan.id,
            status: 'expired',
            starts_at: new Date(),
          },
        });

    const invoice = await this.prisma.billingInvoice.create({
      data: {
        tenant_id: tenantId,
        subscription_id: subscription.id,
        invoice_no: invoiceNo,
        amount,
        currency: 'IRR',
        status: 'pending',
      },
    });

    const payment = await this.prisma.payment.create({
      data: {
        tenant_id: tenantId,
        billing_invoice_id: invoice.id,
        provider: 'zarinpal',
        amount,
        status: 'initiated',
      },
    });

    const gateway = await this.zarinpal.requestPayment({
      amount,
      description: `خرید پلن ${plan.name}`,
      metadata: { invoice_no: invoiceNo },
    });

    await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: 'pending_gateway', authority: gateway.authority },
    });

    await this.prisma.paymentGatewayEvent.create({
      data: {
        provider: 'zarinpal',
        event_type: 'payment.request',
        authority: gateway.authority,
        payload_json: { invoiceNo, amount, planCode },
      },
    });

    return {
      billingInvoiceId: invoice.id,
      paymentId: payment.id,
      gateway: { provider: 'zarinpal', redirectUrl: gateway.redirectUrl },
    };
  }

  // ------------------------------------------------------------
  // Verify callback زرین‌پال
  // ------------------------------------------------------------
  async verifyPayment(authority: string, status: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { authority },
      include: { billing_invoice: true },
    });

    if (!payment) {
      throw new NotFoundException({
        code: 'PAYMENT_NOT_FOUND',
        message_fa: 'رکورد پرداخت یافت نشد',
      });
    }

    await this.prisma.paymentGatewayEvent.create({
      data: {
        provider: 'zarinpal',
        event_type: 'payment.callback',
        authority,
        payload_json: { status },
        processed_at: new Date(),
      },
    });

    if (status !== 'OK') {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'canceled' },
      });
      return { paymentStatus: 'canceled', subscriptionStatus: null };
    }

    // اگر قبلاً paid شده (idempotency)
    if (payment.status === 'paid') {
      return { paymentStatus: 'paid', subscriptionStatus: 'active', refId: payment.ref_id };
    }

    const verified = await this.zarinpal.verifyPayment({
      authority,
      amount: Number(payment.amount),
    });

    if (!verified) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'failed' },
      });
      return { paymentStatus: 'failed', subscriptionStatus: null };
    }

    // فعال‌سازی اشتراک در یک transaction اتمی
    const now = new Date();
    const periodDays =
      payment.billing_invoice.subscription_id
        ? await this.getPlanPeriodDays(payment.billing_invoice.subscription_id)
        : 30;

    const result = await this.prisma.$transaction(async (tx) => {
      // 1) پرداخت موفق
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'paid', ref_id: verified.refId, paid_at: now },
      });

      // 2) صورتحساب
      await tx.billingInvoice.update({
        where: { id: payment.billing_invoice_id },
        data: { status: 'paid', paid_at: now },
      });

      // 3) اشتراک
      const subscription = await tx.subscription.findUniqueOrThrow({
        where: { id: payment.billing_invoice.subscription_id },
        include: { plan: { include: { plan_features: true } } },
      });

      const endsAt = new Date(now.getTime() + periodDays * 24 * 3600 * 1000);

      await tx.subscription.update({
        where: { id: subscription.id },
        data: {
          status: 'active',
          starts_at: now,
          ends_at: endsAt,
          trial_ends_at: null,
        },
      });

      // 4) snapshot فیچرهای پلن جدید
      await tx.subscriptionItem.deleteMany({
        where: { subscription_id: subscription.id },
      });
      for (const f of subscription.plan.plan_features) {
        await tx.subscriptionItem.create({
          data: {
            subscription_id: subscription.id,
            feature_key: f.feature_key,
            resolved_value: f.feature_value,
          },
        });
      }

      // 5) فعال‌سازی tenant
      await tx.tenant.update({
        where: { id: payment.tenant_id },
        data: {
          status: 'active',
          activated_at: now,
          suspended_at: null,
          trial_ends_at: null,
        },
      });

      // 6) audit
      await tx.auditLog.create({
        data: {
          tenant_id: payment.tenant_id,
          action: 'payment.verified',
          entity_type: 'payment',
          entity_id: payment.id,
          after_json: { refId: verified.refId, amount: Number(payment.amount) },
        },
      });

      return { subscriptionStatus: 'active', endsAt };
    });

    return {
      paymentStatus: 'paid',
      subscriptionStatus: result.subscriptionStatus,
      refId: verified.refId,
      subscriptionEndsAt: result.endsAt,
    };
  }

  private async getPlanPeriodDays(subscriptionId: string): Promise<number> {
    const sub = await this.prisma.subscription.findUniqueOrThrow({
      where: { id: subscriptionId },
      include: { plan: true },
    });
    if (sub.plan.billing_period === 'yearly') return 365;
    if (sub.plan.billing_period === 'lifetime') return 36500;
    return 30;
  }

  async listInvoices(tenantId: string, page = 1, pageSize = 20) {
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.billingInvoice.findMany({
        where: { tenant_id: tenantId },
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { payments: { orderBy: { created_at: 'desc' }, take: 1 } },
      }),
      this.prisma.billingInvoice.count({ where: { tenant_id: tenantId } }),
    ]);

    return {
      items: rows.map((i) => ({
        id: i.id,
        invoiceNo: i.invoice_no,
        amount: Number(i.amount),
        currency: i.currency,
        status: i.status,
        paidAt: i.paid_at,
        createdAt: i.created_at,
        refId: i.payments[0]?.ref_id ?? null,
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }
}
