import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCreditPaymentDto } from './dto/create-credit-payment.dto';
import { CustomersService } from '../customers/customers.service';

@Injectable()
export class CreditPaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    tenantId: string,
    input: { page: number; pageSize: number; customerId?: string; from?: string; to?: string },
  ) {
    const { page, pageSize, customerId, from, to } = input;
    const where: any = { tenant_id: tenantId };
    if (customerId) where.customer_id = customerId;
    if (from || to) {
      where.payment_date = {};
      if (from) where.payment_date.gte = new Date(from);
      if (to) where.payment_date.lte = new Date(to);
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.creditPayment.findMany({
        where,
        orderBy: [{ payment_date: 'desc' }, { created_at: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { customer: { select: { id: true, name: true, phone: true } } },
      }),
      this.prisma.creditPayment.count({ where }),
    ]);

    return {
      items: rows.map((p) => ({
        id: p.id,
        customer: p.customer,
        amount: Number(p.amount),
        paymentDate: p.payment_date,
        paymentMethod: p.payment_method,
        notes: p.notes,
        createdAt: p.created_at,
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async create(tenantId: string, userId: string, dto: CreateCreditPaymentDto) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: dto.customerId, tenant_id: tenantId, deleted_at: null },
      include: { balance: true },
    });
    if (!customer) {
      throw new BadRequestException({ code: 'BUSINESS_RULE_VIOLATION', message_fa: 'مشتری معتبر نیست' });
    }

    const amount = new Prisma.Decimal(dto.amount);
    const currentDebt = new Prisma.Decimal(customer.balance?.debt_amount ?? 0);
    if (amount.gt(currentDebt)) {
      throw new BadRequestException({
        code: 'BUSINESS_RULE_VIOLATION',
        message_fa: 'مبلغ دریافتی بیشتر از بدهی فعلی مشتری است',
        details: { currentDebt: currentDebt.toString() },
      });
    }

    const payment = await this.prisma.$transaction(async (tx) => {
      const p = await tx.creditPayment.create({
        data: {
          tenant_id: tenantId,
          customer_id: dto.customerId,
          amount,
          payment_date: new Date(dto.paymentDate),
          payment_method: dto.paymentMethod,
          notes: dto.notes ?? null,
          created_by: userId,
        },
      });

      await CustomersService.applyDebtDelta(tx, tenantId, dto.customerId, amount.neg());

      await tx.auditLog.create({
        data: {
          tenant_id: tenantId,
          actor_user_id: userId,
          action: 'creditpayment.created',
          entity_type: 'credit_payment',
          entity_id: p.id,
          after_json: { customerId: dto.customerId, amount: amount.toString() },
        },
      });

      return p;
    });

    return { id: payment.id };
  }

  async remove(tenantId: string, userId: string, id: string) {
    const payment = await this.prisma.creditPayment.findFirst({
      where: { id, tenant_id: tenantId },
    });
    if (!payment) {
      throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'رکورد دریافت نسیه یافت نشد' });
    }

    await this.prisma.$transaction(async (tx) => {
      // برگشت بدهی (افزایش دوباره)
      await CustomersService.applyDebtDelta(
        tx,
        tenantId,
        payment.customer_id,
        new Prisma.Decimal(payment.amount),
      );
      await tx.creditPayment.delete({ where: { id } });
      await tx.auditLog.create({
        data: {
          tenant_id: tenantId,
          actor_user_id: userId,
          action: 'creditpayment.deleted',
          entity_type: 'credit_payment',
          entity_id: id,
        },
      });
    });

    return { ok: true };
  }
}
