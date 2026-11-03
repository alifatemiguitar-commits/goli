import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    tenantId: string,
    input: {
      page: number;
      pageSize: number;
      q?: string;
      customerType?: string;
      onlyDebtors?: string;
    },
  ) {
    const { page, pageSize, q, customerType, onlyDebtors } = input;
    const where: any = { tenant_id: tenantId, deleted_at: null };
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q } },
      ];
    }
    if (customerType) where.customer_type = customerType;
    if (onlyDebtors === 'true') {
      where.balance = { debt_amount: { gt: 0 } };
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { balance: true },
      }),
      this.prisma.customer.count({ where }),
    ]);

    return {
      items: rows.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        customerType: c.customer_type,
        creditLimit: Number(c.credit_limit),
        debtAmount: Number(c.balance?.debt_amount ?? 0),
        notes: c.notes,
        createdAt: c.created_at,
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async detail(tenantId: string, id: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, tenant_id: tenantId, deleted_at: null },
      include: {
        balance: true,
        sale_invoices: {
          where: { deleted_at: null },
          orderBy: { invoice_date: 'desc' },
          take: 20,
          select: {
            id: true,
            invoice_no: true,
            invoice_date: true,
            total_amount: true,
            created_at: true,
          },
        },
        credit_payments: {
          orderBy: { payment_date: 'desc' },
          take: 20,
        },
        customer_checks: {
          orderBy: { due_date: 'asc' },
          take: 20,
        },
      },
    });
    if (!customer) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message_fa: 'مشتری یافت نشد',
      });
    }
    return customer;
  }

  async create(tenantId: string, dto: any) {
    if (dto.phone) {
      const exists = await this.prisma.customer.findFirst({
        where: { tenant_id: tenantId, deleted_at: null, phone: dto.phone.trim() },
        select: { id: true },
      });
      if (exists) {
        throw new BadRequestException({
          code: 'RESOURCE_CONFLICT',
          message_fa: 'مشتری با این شماره تماس قبلاً ثبت شده است',
        });
      }
    }

    const customer = await this.prisma.$transaction(async (tx) => {
      const c = await tx.customer.create({
        data: {
          tenant_id: tenantId,
          name: dto.name.trim(),
          phone: dto.phone?.trim() ?? null,
          customer_type: dto.customerType ?? 'cash',
          credit_limit: new Prisma.Decimal(dto.creditLimit ?? 0),
          notes: dto.notes ?? null,
        },
      });
      await tx.customerBalance.create({
        data: {
          tenant_id: tenantId,
          customer_id: c.id,
          debt_amount: new Prisma.Decimal(0),
        },
      });
      return c;
    });

    return { id: customer.id, name: customer.name };
  }

  async update(tenantId: string, id: string, dto: any) {
    await this.detail(tenantId, id);
    const customer = await this.prisma.customer.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        phone: dto.phone === undefined ? undefined : dto.phone?.trim() || null,
        customer_type: dto.customerType ?? undefined,
        credit_limit:
          dto.creditLimit === undefined
            ? undefined
            : new Prisma.Decimal(dto.creditLimit),
        notes: dto.notes === undefined ? undefined : dto.notes,
      },
    });
    return { id: customer.id, name: customer.name };
  }

  async remove(tenantId: string, id: string) {
    const customer = await this.detail(tenantId, id);
    const debt = Number(customer.balance?.debt_amount ?? 0);
    if (debt > 0) {
      throw new BadRequestException({
        code: 'BUSINESS_RULE_VIOLATION',
        message_fa: 'این مشتری بدهی تسویه‌نشده دارد و قابل حذف نیست',
        details: { debtAmount: debt },
      });
    }
    await this.prisma.customer.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
    return { ok: true };
  }

  /**
   * تغییر بدهی مشتری با قفل سطری — delta مثبت یعنی افزایش بدهی (فروش نسیه)،
   * delta منفی یعنی کاهش بدهی (دریافت نسیه). بدهی نباید منفی شود.
   */
  static async applyDebtDelta(
    tx: Prisma.TransactionClient,
    tenantId: string,
    customerId: string,
    delta: Prisma.Decimal,
  ) {
    const rows = await tx.$queryRaw<{ id: string; debt_amount: Prisma.Decimal }[]>`
      SELECT id, debt_amount
      FROM customer_balances
      WHERE tenant_id = ${tenantId}::uuid AND customer_id = ${customerId}::uuid
      FOR UPDATE
    `;

    if (rows.length === 0) {
      await tx.customerBalance.create({
        data: {
          tenant_id: tenantId,
          customer_id: customerId,
          debt_amount: Prisma.Decimal.max(delta, new Prisma.Decimal(0)),
        },
      });
      return;
    }

    const current = new Prisma.Decimal(rows[0].debt_amount);
    const next = current.plus(delta);
    if (next.lt(0)) {
      throw new BadRequestException({
        code: 'BUSINESS_RULE_VIOLATION',
        message_fa: 'مبلغ دریافتی از بدهی مشتری بیشتر است',
      });
    }

    await tx.customerBalance.update({
      where: { id: rows[0].id },
      data: { debt_amount: next },
    });
  }
}
