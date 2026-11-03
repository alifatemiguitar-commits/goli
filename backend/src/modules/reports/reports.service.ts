import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  // ------------------------------------------------------------
  // حسابداری روزانه: تجمیع درآمد روز به تفکیک روش پرداخت
  // + دریافت‌های نسیه + چک‌های دریافتی + کرایه حمل
  // ------------------------------------------------------------
  async dailyAccounting(tenantId: string, date: string) {
    const day = new Date(date);
    if (isNaN(day.getTime())) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message_fa: 'تاریخ نامعتبر است' });
    }

    // فروش روز به تفکیک روش پرداخت
    const salesByMethod = await this.prisma.$queryRaw<
      { payment_method: string; total: string; invoice_count: string }[]
    >`
      SELECT sps.payment_method,
             COALESCE(SUM(sps.amount)::float8, 0)  AS total,
             COUNT(DISTINCT si.id)::int             AS invoice_count
      FROM sale_payment_splits sps
      JOIN sale_invoices si ON si.id = sps.sale_invoice_id
      WHERE si.tenant_id = ${tenantId}::uuid
        AND si.deleted_at IS NULL
        AND si.invoice_date = ${day}::date
      GROUP BY sps.payment_method
    `;

    const [invoiceStats] = await this.prisma.$queryRaw<
      { invoice_count: number; subtotal: number; discount: number; total: number }[]
    >`
      SELECT COUNT(*)::int                          AS invoice_count,
             COALESCE(SUM(subtotal_amount)::float8,0) AS subtotal,
             COALESCE(SUM(discount_amount)::float8,0) AS discount,
             COALESCE(SUM(total_amount)::float8,0)    AS total
      FROM sale_invoices
      WHERE tenant_id = ${tenantId}::uuid
        AND deleted_at IS NULL
        AND invoice_date = ${day}::date
    `;

    const [creditReceived] = await this.prisma.$queryRaw<{ total: number }[]>`
      SELECT COALESCE(SUM(amount)::float8, 0) AS total
      FROM credit_payments
      WHERE tenant_id = ${tenantId}::uuid AND payment_date = ${day}::date
    `;

    const [checksReceived] = await this.prisma.$queryRaw<{ total: number; cnt: number }[]>`
      SELECT COALESCE(SUM(amount)::float8, 0) AS total, COUNT(*)::int AS cnt
      FROM customer_checks
      WHERE tenant_id = ${tenantId}::uuid AND created_at::date = ${day}::date
    `;

    const [transport] = await this.prisma.$queryRaw<{ total: number }[]>`
      SELECT COALESCE(SUM(amount)::float8, 0) AS total
      FROM transport_costs
      WHERE tenant_id = ${tenantId}::uuid AND cost_date = ${day}::date
    `;

    const [wastage] = await this.prisma.$queryRaw<{ total_qty: number }[]>`
      SELECT COALESCE(SUM(qty)::float8, 0) AS total_qty
      FROM wastages
      WHERE tenant_id = ${tenantId}::uuid AND wastage_date = ${day}::date
    `;

    const closure = await this.prisma.dailyAccountingClosure.findFirst({
      where: { tenant_id: tenantId, closure_date: day },
    });

    const methodMap = Object.fromEntries(
      salesByMethod.map((r) => [r.payment_method, { total: Number(r.total), invoiceCount: Number(r.invoice_count) }]),
    );

    return {
      date,
      sales: {
        invoiceCount: invoiceStats.invoice_count,
        subtotal: invoiceStats.subtotal,
        discount: invoiceStats.discount,
        total: invoiceStats.total,
        byMethod: methodMap,
      },
      creditReceivedTotal: creditReceived.total,
      checksReceived: { total: checksReceived.total, count: checksReceived.cnt },
      transportTotal: transport.total,
      wastageQtyTotal: wastage.total_qty,
      netCashFlow:
        (methodMap['cash']?.total ?? 0) +
        (methodMap['card']?.total ?? 0) +
        (methodMap['transfer']?.total ?? 0) +
        creditReceived.total -
        transport.total,
      isClosed: !!closure,
      closedAt: closure?.created_at ?? null,
    };
  }

  // ------------------------------------------------------------
  // بستن صندوق روز (یک‌بار برای هر روز — upsert)
  // ------------------------------------------------------------
  async closeDay(tenantId: string, userId: string, date: string) {
    const report = await this.dailyAccounting(tenantId, date);
    const day = new Date(date);

    const byMethod = report.sales.byMethod as Record<string, { total: number }>;

    const closure = await this.prisma.dailyAccountingClosure.upsert({
      where: { tenant_id_closure_date: { tenant_id: tenantId, closure_date: day } },
      create: {
        tenant_id: tenantId,
        closure_date: day,
        cash_total: byMethod['cash']?.total ?? 0,
        card_total: (byMethod['card']?.total ?? 0) + (byMethod['transfer']?.total ?? 0),
        credit_total: byMethod['credit']?.total ?? 0,
        check_total: byMethod['check']?.total ?? 0,
        transport_total: report.transportTotal,
        closed_by: userId,
      },
      update: {
        cash_total: byMethod['cash']?.total ?? 0,
        card_total: (byMethod['card']?.total ?? 0) + (byMethod['transfer']?.total ?? 0),
        credit_total: byMethod['credit']?.total ?? 0,
        check_total: byMethod['check']?.total ?? 0,
        transport_total: report.transportTotal,
        closed_by: userId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        tenant_id: tenantId,
        actor_user_id: userId,
        action: 'accounting.day_closed',
        entity_type: 'daily_accounting_closure',
        entity_id: closure.id,
        after_json: { date },
      },
    });

    return { id: closure.id, date, report };
  }

  // ------------------------------------------------------------
  // گزارش تجمیعی فروش در بازه
  // ------------------------------------------------------------
  async salesSummary(tenantId: string, from: string, to: string) {
    const fromDay = new Date(from);
    const toDay = new Date(to);

    const [totals] = await this.prisma.$queryRaw<
      { invoice_count: number; total: number; discount: number }[]
    >`
      SELECT COUNT(*)::int AS invoice_count,
             COALESCE(SUM(total_amount)::float8,0) AS total,
             COALESCE(SUM(discount_amount)::float8,0) AS discount
      FROM sale_invoices
      WHERE tenant_id = ${tenantId}::uuid
        AND deleted_at IS NULL
        AND invoice_date BETWEEN ${fromDay}::date AND ${toDay}::date
    `;

    const byMethod = await this.prisma.$queryRaw<{ payment_method: string; total: string }[]>`
      SELECT sps.payment_method, COALESCE(SUM(sps.amount)::float8,0) AS total
      FROM sale_payment_splits sps
      JOIN sale_invoices si ON si.id = sps.sale_invoice_id
      WHERE si.tenant_id = ${tenantId}::uuid
        AND si.deleted_at IS NULL
        AND si.invoice_date BETWEEN ${fromDay}::date AND ${toDay}::date
      GROUP BY sps.payment_method
    `;

    const byDay = await this.prisma.$queryRaw<{ day: string; total: string; cnt: string }[]>`
      SELECT invoice_date::text AS day,
             COALESCE(SUM(total_amount)::float8,0) AS total,
             COUNT(*)::int AS cnt
      FROM sale_invoices
      WHERE tenant_id = ${tenantId}::uuid
        AND deleted_at IS NULL
        AND invoice_date BETWEEN ${fromDay}::date AND ${toDay}::date
      GROUP BY invoice_date
      ORDER BY invoice_date
    `;

    return {
      from,
      to,
      invoiceCount: totals.invoice_count,
      totalSales: totals.total,
      totalDiscount: totals.discount,
      byMethod: Object.fromEntries(byMethod.map((r) => [r.payment_method, Number(r.total)])),
      byDay: byDay.map((r) => ({ day: r.day, total: Number(r.total), invoiceCount: Number(r.cnt) })),
    };
  }

  // ------------------------------------------------------------
  // پرفروش‌ترین محصولات در بازه
  // ------------------------------------------------------------
  async topProducts(tenantId: string, from: string, to: string, limit: number) {
    const rows = await this.prisma.$queryRaw<
      { product_id: string; name: string; unit: string; qty: string; revenue: string }[]
    >`
      SELECT p.id AS product_id, p.name, p.unit,
             COALESCE(SUM(si.qty)::float8,0)        AS qty,
             COALESCE(SUM(si.line_total)::float8,0)  AS revenue
      FROM sale_items si
      JOIN sale_invoices inv ON inv.id = si.sale_invoice_id
      JOIN products p        ON p.id = si.product_id
      WHERE inv.tenant_id = ${tenantId}::uuid
        AND inv.deleted_at IS NULL
        AND inv.invoice_date BETWEEN ${new Date(from)}::date AND ${new Date(to)}::date
      GROUP BY p.id, p.name, p.unit
      ORDER BY revenue DESC
      LIMIT ${limit}
    `;

    return rows.map((r) => ({
      productId: r.product_id,
      name: r.name,
      unit: r.unit,
      qty: Number(r.qty),
      revenue: Number(r.revenue),
    }));
  }

  // ------------------------------------------------------------
  // گزارش فروش به تفکیک فروشنده
  // ------------------------------------------------------------
  async salesBySeller(tenantId: string, from: string, to: string) {
    const rows = await this.prisma.$queryRaw<
      { seller_id: string; seller_name: string; invoice_count: string; total: string }[]
    >`
      SELECT u.id AS seller_id, u.display_name AS seller_name,
             COUNT(*)::int AS invoice_count,
             COALESCE(SUM(inv.total_amount)::float8,0) AS total
      FROM sale_invoices inv
      JOIN users u ON u.id = inv.created_by
      WHERE inv.tenant_id = ${tenantId}::uuid
        AND inv.deleted_at IS NULL
        AND inv.invoice_date BETWEEN ${new Date(from)}::date AND ${new Date(to)}::date
      GROUP BY u.id, u.display_name
      ORDER BY total DESC
    `;

    return rows.map((r) => ({
      sellerId: r.seller_id,
      sellerName: r.seller_name,
      invoiceCount: Number(r.invoice_count),
      total: Number(r.total),
    }));
  }
}
