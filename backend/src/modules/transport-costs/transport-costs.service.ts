import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateTransportCostDto } from './dto/create-transport-cost.dto';

@Injectable()
export class TransportCostsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    tenantId: string,
    input: { page: number; pageSize: number; from?: string; to?: string },
  ) {
    const { page, pageSize, from, to } = input;
    const where: any = { tenant_id: tenantId };
    if (from || to) {
      where.cost_date = {};
      if (from) where.cost_date.gte = new Date(from);
      if (to) where.cost_date.lte = new Date(to);
    }

    const [rows, total, sum] = await this.prisma.$transaction([
      this.prisma.transportCost.findMany({
        where,
        orderBy: [{ cost_date: 'desc' }, { created_at: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.transportCost.count({ where }),
      this.prisma.transportCost.aggregate({ where, _sum: { amount: true } }),
    ]);

    return {
      items: rows.map((t) => ({
        id: t.id,
        costDate: t.cost_date,
        amount: Number(t.amount),
        description: t.description,
        createdAt: t.created_at,
      })),
      totals: { amountInFilter: Number(sum._sum.amount ?? 0) },
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async create(tenantId: string, userId: string, dto: CreateTransportCostDto) {
    const cost = await this.prisma.transportCost.create({
      data: {
        tenant_id: tenantId,
        cost_date: new Date(dto.costDate),
        amount: new Prisma.Decimal(dto.amount),
        description: dto.description ?? null,
        created_by: userId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        tenant_id: tenantId,
        actor_user_id: userId,
        action: 'transport.created',
        entity_type: 'transport_cost',
        entity_id: cost.id,
        after_json: { amount: dto.amount },
      },
    });

    return { id: cost.id };
  }

  async remove(tenantId: string, userId: string, id: string) {
    const cost = await this.prisma.transportCost.findFirst({
      where: { id, tenant_id: tenantId },
    });
    if (!cost) {
      throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'رکورد کرایه یافت نشد' });
    }

    await this.prisma.transportCost.delete({ where: { id } });
    await this.prisma.auditLog.create({
      data: {
        tenant_id: tenantId,
        actor_user_id: userId,
        action: 'transport.deleted',
        entity_type: 'transport_cost',
        entity_id: id,
      },
    });
    return { ok: true };
  }
}
