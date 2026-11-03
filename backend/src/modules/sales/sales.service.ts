import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSaleInvoiceDto } from './dto/create-sale-invoice.dto';
import { CustomersService } from '../customers/customers.service';
import { randomInt } from 'crypto';

interface DataScope {
  salesOwnOnly: boolean;
  salesTodayOnly: boolean;
}

@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  // ------------------------------------------------------------
  // لیست فاکتورها با اعمال data-scope فروشنده
  // ------------------------------------------------------------
  async list(
    tenantId: string,
    userId: string,
    scope: DataScope,
    input: { page: number; pageSize: number; from?: string; to?: string; customerId?: string },
  ) {
    const { page, pageSize, from, to, customerId } = input;
    const where: any = { tenant_id: tenantId, deleted_at: null };

    if (scope.salesOwnOnly) where.created_by = userId;
    if (scope.salesTodayOnly) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      where.invoice_date = { gte: today, lt: tomorrow };
    } else if (from || to) {
      where.invoice_date = {};
      if (from) where.invoice_date.gte = new Date(from);
      if (to) where.invoice_date.lte = new Date(to);
    }
    if (customerId) where.customer_id = customerId;

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.saleInvoice.findMany({
        where,
        orderBy: [{ invoice_date: 'desc' }, { created_at: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          customer: { select: { id: true, name: true, phone: true } },
          creator: { select: { id: true, display_name: true } },
          payment_splits: true,
          _count: { select: { items: true } },
        },
      }),
      this.prisma.saleInvoice.count({ where }),
    ]);

    return {
      items: rows.map((inv) => ({
        id: inv.id,
        invoiceNo: inv.invoice_no,
        invoiceDate: inv.invoice_date,
        customer: inv.customer,
        seller: inv.creator?.display_name ?? null,
        subtotalAmount: Number(inv.subtotal_amount),
        discountAmount: Number(inv.discount_amount),
        totalAmount: Number(inv.total_amount),
        itemCount: inv._count.items,
        payments: inv.payment_splits.map((p) => ({
          method: p.payment_method,
          amount: Number(p.amount),
          referenceNo: p.reference_no,
        })),
        createdAt: inv.created_at,
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async detail(tenantId: string, userId: string, scope: DataScope, id: string) {
    const invoice = await this.prisma.saleInvoice.findFirst({
      where: { id, tenant_id: tenantId, deleted_at: null },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        creator: { select: { id: true, display_name: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, unit: true } },
            greenhouse: { select: { id: true, name: true } },
          },
        },
        payment_splits: {
          include: {
            card_reader: { select: { id: true, name: true } },
            bank_card: { select: { id: true, title: true, masked_pan: true } },
          },
        },
      },
    });
    if (!invoice) {
      throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'فاکتور یافت نشد' });
    }

    // data-scope در جزئیات هم اعمال می‌شود
    if (scope.salesOwnOnly && invoice.created_by !== userId) {
      throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'فاکتور یافت نشد' });
    }

    return invoice;
  }

  // ------------------------------------------------------------
  // ثبت فاکتور فروش — تراکنش کامل:
  // ۱) اعتبارسنجی split-payment ۲) کاهش موجودی با قفل سطری
  // ۳) افزایش بدهی برای نسیه ۴) چک سقف اعتبار ۵) audit log
  // ------------------------------------------------------------
  async create(tenantId: string, userId: string, dto: CreateSaleInvoiceDto) {
    // --- محاسبات مبلغی ---
    const subtotal = dto.items.reduce(
      (acc, i) => acc.plus(new Prisma.Decimal(i.qty).mul(i.unitPrice)),
      new Prisma.Decimal(0),
    );
    const discount = new Prisma.Decimal(dto.discountAmount ?? 0);
    const total = subtotal.minus(discount);

    if (total.lte(0)) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message_fa: 'مبلغ کل فاکتور باید بیشتر از صفر باشد',
      });
    }
    if (discount.gt(subtotal)) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message_fa: 'تخفیف نمی‌تواند بیشتر از جمع اقلام باشد',
      });
    }

    const paidTotal = dto.payments.reduce(
      (acc, p) => acc.plus(p.amount),
      new Prisma.Decimal(0),
    );
    if (!paidTotal.eq(total)) {
      throw new BadRequestException({
        code: 'PAYMENT_SPLIT_MISMATCH',
        message_fa: 'مجموع مبالغ پرداخت باید دقیقاً برابر مبلغ فاکتور باشد',
        details: { total: total.toString(), paid: paidTotal.toString() },
      });
    }

    const creditAmount = dto.payments
      .filter((p) => p.paymentMethod === 'credit')
      .reduce((acc, p) => acc.plus(p.amount), new Prisma.Decimal(0));

    // --- اعتبارسنجی موجودیت‌ها ---
    if (dto.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: dto.customerId, tenant_id: tenantId, deleted_at: null },
      });
      if (!customer) {
        throw new BadRequestException({ code: 'BUSINESS_RULE_VIOLATION', message_fa: 'مشتری معتبر نیست' });
      }
    }
    if (creditAmount.gt(0) && !dto.customerId) {
      throw new BadRequestException({
        code: 'BUSINESS_RULE_VIOLATION',
        message_fa: 'فروش نسیه بدون انتخاب مشتری ممکن نیست',
      });
    }

    const productIds = [...new Set(dto.items.map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, tenant_id: tenantId, deleted_at: null, is_active: true },
      select: { id: true },
    });
    if (products.length !== productIds.length) {
      throw new BadRequestException({
        code: 'BUSINESS_RULE_VIOLATION',
        message_fa: 'یک یا چند محصول نامعتبر یا غیرفعال است',
      });
    }

    // --- شماره فاکتور یکتا در tenant ---
    const invoiceNo = await this.nextInvoiceNo(tenantId);

    // --- تراکنش اصلی ---
    const invoice = await this.prisma.$transaction(async (tx) => {
      // چک سقف اعتبار مشتری قبل از ثبت
      if (creditAmount.gt(0) && dto.customerId) {
        const bal = await tx.customerBalance.findUnique({
          where: { customer_id: dto.customerId },
        });
        const customer = await tx.customer.findUniqueOrThrow({
          where: { id: dto.customerId },
        });
        const limit = new Prisma.Decimal(customer.credit_limit);
        const currentDebt = new Prisma.Decimal(bal?.debt_amount ?? 0);
        if (limit.gt(0) && currentDebt.plus(creditAmount).gt(limit)) {
          throw new BadRequestException({
            code: 'CREDIT_LIMIT_EXCEEDED',
            message_fa: 'این فروش نسیه از سقف اعتبار مشتری بیشتر است',
            details: {
              creditLimit: limit.toString(),
              currentDebt: currentDebt.toString(),
              thisCredit: creditAmount.toString(),
            },
          });
        }
      }

      const inv = await tx.saleInvoice.create({
        data: {
          tenant_id: tenantId,
          invoice_no: invoiceNo,
          customer_id: dto.customerId ?? null,
          invoice_date: new Date(dto.invoiceDate),
          subtotal_amount: subtotal,
          discount_amount: discount,
          total_amount: total,
          notes: dto.notes ?? null,
          created_by: userId,
          items: {
            create: dto.items.map((i) => ({
              product_id: i.productId,
              greenhouse_id: i.greenhouseId ?? null,
              qty: new Prisma.Decimal(i.qty),
              unit_price: new Prisma.Decimal(i.unitPrice),
              line_total: new Prisma.Decimal(i.qty).mul(i.unitPrice),
            })),
          },
          payment_splits: {
            create: dto.payments.map((p) => ({
              payment_method: p.paymentMethod,
              amount: new Prisma.Decimal(p.amount),
              card_reader_id: p.cardReaderId ?? null,
              bank_card_id: p.bankCardId ?? null,
              reference_no: p.referenceNo ?? null,
            })),
          },
        },
      });

      // کاهش موجودی هر قلم (قفل سطری + ممنوعیت منفی)
      for (const item of dto.items) {
        await this.applyInventoryOut(
          tx,
          tenantId,
          item.productId,
          item.greenhouseId ?? null,
          new Prisma.Decimal(item.qty),
        );
      }

      // افزایش بدهی برای پرداخت نسیه
      if (creditAmount.gt(0) && dto.customerId) {
        await CustomersService.applyDebtDelta(tx, tenantId, dto.customerId, creditAmount);
      }

      await tx.auditLog.create({
        data: {
          tenant_id: tenantId,
          actor_user_id: userId,
          action: 'sale.created',
          entity_type: 'sale_invoice',
          entity_id: inv.id,
          after_json: {
            invoiceNo,
            total: total.toString(),
            itemCount: dto.items.length,
            creditAmount: creditAmount.toString(),
          },
        },
      });

      return inv;
    });

    return { id: invoice.id, invoiceNo };
  }

  // ------------------------------------------------------------
  // حذف فاکتور + برگشت کامل موجودی و بدهی
  // ------------------------------------------------------------
  async remove(tenantId: string, userId: string, id: string) {
    const invoice = await this.prisma.saleInvoice.findFirst({
      where: { id, tenant_id: tenantId, deleted_at: null },
      include: { items: true, payment_splits: true },
    });
    if (!invoice) {
      throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'فاکتور یافت نشد' });
    }

    await this.prisma.$transaction(async (tx) => {
      // برگشت موجودی
      for (const item of invoice.items) {
        await this.applyInventoryIn(
          tx,
          tenantId,
          item.product_id,
          item.greenhouse_id,
          new Prisma.Decimal(item.qty),
        );
      }

      // برگشت بدهی نسیه
      const creditAmount = invoice.payment_splits
        .filter((p) => p.payment_method === 'credit')
        .reduce((acc, p) => acc.plus(p.amount), new Prisma.Decimal(0));
      if (creditAmount.gt(0) && invoice.customer_id) {
        await CustomersService.applyDebtDelta(
          tx,
          tenantId,
          invoice.customer_id,
          creditAmount.neg(),
        );
      }

      await tx.saleInvoice.update({
        where: { id },
        data: { deleted_at: new Date() },
      });

      await tx.auditLog.create({
        data: {
          tenant_id: tenantId,
          actor_user_id: userId,
          action: 'sale.deleted',
          entity_type: 'sale_invoice',
          entity_id: id,
          before_json: { invoiceNo: invoice.invoice_no, total: invoice.total_amount.toString() },
        },
      });
    });

    return { ok: true };
  }

  // ------------------------------------------------------------
  // ابزارهای داخلی موجودی (همان الگوی قفل سطری stage 8)
  // ------------------------------------------------------------
  private async applyInventoryOut(
    tx: Prisma.TransactionClient,
    tenantId: string,
    productId: string,
    greenhouseId: string | null,
    qty: Prisma.Decimal,
  ) {
    const rows = await tx.$queryRaw<{ id: string; qty_on_hand: Prisma.Decimal }[]>`
      SELECT id, qty_on_hand FROM inventory_balances
      WHERE tenant_id = ${tenantId}::uuid
        AND product_id = ${productId}::uuid
        AND ${greenhouseId === null ? Prisma.sql`greenhouse_id IS NULL` : Prisma.sql`greenhouse_id = ${greenhouseId}::uuid`}
      FOR UPDATE
    `;

    if (rows.length === 0) {
      throw new BadRequestException({
        code: 'INSUFFICIENT_INVENTORY',
        message_fa: 'برای این محصول موجودی ثبت نشده است',
        details: { productId },
      });
    }

    const current = new Prisma.Decimal(rows[0].qty_on_hand);
    const next = current.minus(qty);
    if (next.lt(0)) {
      throw new BadRequestException({
        code: 'INSUFFICIENT_INVENTORY',
        message_fa: 'موجودی این محصول برای ثبت فروش کافی نیست',
        details: { productId, available: current.toString(), requested: qty.toString() },
      });
    }

    await tx.inventoryBalance.update({
      where: { id: rows[0].id },
      data: { qty_on_hand: next },
    });
  }

  private async applyInventoryIn(
    tx: Prisma.TransactionClient,
    tenantId: string,
    productId: string,
    greenhouseId: string | null,
    qty: Prisma.Decimal,
  ) {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM inventory_balances
      WHERE tenant_id = ${tenantId}::uuid
        AND product_id = ${productId}::uuid
        AND ${greenhouseId === null ? Prisma.sql`greenhouse_id IS NULL` : Prisma.sql`greenhouse_id = ${greenhouseId}::uuid`}
      FOR UPDATE
    `;
    if (rows.length > 0) {
      await tx.inventoryBalance.update({
        where: { id: rows[0].id },
        data: { qty_on_hand: { increment: qty } },
      });
    }
  }

  private async nextInvoiceNo(tenantId: string): Promise<string> {
    const last = await this.prisma.saleInvoice.findFirst({
      where: { tenant_id: tenantId },
      orderBy: { created_at: 'desc' },
      select: { invoice_no: true },
    });
    const lastNum = last ? parseInt(last.invoice_no.replace(/\D/g, ''), 10) || 0 : 0;
    return `F-${(lastNum + 1).toString().padStart(6, '0')}-${randomInt(10, 99)}`;
  }
}
