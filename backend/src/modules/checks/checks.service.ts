import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCheckDto, UpdateCheckStatusDto } from './dto/checks.dto';

@Injectable()
export class ChecksService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    tenantId: string,
    input: { page: number; pageSize: number; status?: string; customerId?: string; dueSoonDays?: number },
  ) {
    const { page, pageSize, status, customerId, dueSoonDays } = input;
    const where: any = { tenant_id: tenantId };
    if (status) where.status = status;
    if (customerId) where.customer_id = customerId;
    if (dueSoonDays && dueSoonDays > 0) {
      const until = new Date();
      until.setDate(until.getDate() + dueSoonDays);
      where.due_date = { lte: until };
      where.status = 'received';
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.customerCheck.findMany({
        where,
        orderBy: { due_date: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { customer: { select: { id: true, name: true, phone: true } } },
      }),
      this.prisma.customerCheck.count({ where }),
    ]);

    return {
      items: rows.map((c) => ({
        id: c.id,
        customer: c.customer,
        amount: Number(c.amount),
        dueDate: c.due_date,
        status: c.status,
        bankName: c.bank_name,
        serialNo: c.serial_no,
        notes: c.notes,
        createdAt: c.created_at,
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async create(tenantId: string, userId: string, dto: CreateCheckDto) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: dto.customerId, tenant_id: tenantId, deleted_at: null },
      select: { id: true },
    });
    if (!customer) {
      throw new BadRequestException({ code: 'BUSINESS_RULE_VIOLATION', message_fa: 'مشتری معتبر نیست' });
    }

    const check = await this.prisma.customerCheck.create({
      data: {
        tenant_id: tenantId,
        customer_id: dto.customerId,
        amount: new Prisma.Decimal(dto.amount),
        due_date: new Date(dto.dueDate),
        bank_name: dto.bankName ?? null,
        serial_no: dto.serialNo ?? null,
        notes: dto.notes ?? null,
        created_by: userId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        tenant_id: tenantId,
        actor_user_id: userId,
        action: 'check.created',
        entity_type: 'customer_check',
        entity_id: check.id,
        after_json: { amount: dto.amount, dueDate: dto.dueDate },
      },
    });

    return { id: check.id };
  }

  async updateStatus(tenantId: string, userId: string, id: string, dto: UpdateCheckStatusDto) {
    const check = await this.prisma.customerCheck.findFirst({
      where: { id, tenant_id: tenantId },
    });
    if (!check) {
      throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'چک یافت نشد' });
    }

    const updated = await this.prisma.customerCheck.update({
      where: { id },
      data: {
        status: dto.status,
        notes: dto.notes !== undefined ? dto.notes : undefined,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        tenant_id: tenantId,
        actor_user_id: userId,
        action: 'check.status_changed',
        entity_type: 'customer_check',
        entity_id: id,
        before_json: { status: check.status },
        after_json: { status: dto.status },
      },
    });

    return { id: updated.id, status: updated.status };
  }
}
