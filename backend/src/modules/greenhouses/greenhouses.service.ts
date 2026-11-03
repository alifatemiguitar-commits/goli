import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class GreenhousesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    tenantId: string,
    input: { page: number; pageSize: number; q?: string; status?: string },
  ) {
    const { page, pageSize, q, status } = input;
    const where: any = { tenant_id: tenantId, deleted_at: null };

    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { contact_name: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q } },
      ];
    }
    if (status) where.status = status;

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.greenhouse.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.greenhouse.count({ where }),
    ]);

    return {
      items: rows.map((g) => ({
        id: g.id,
        name: g.name,
        contactName: g.contact_name,
        phone: g.phone,
        telegramChatId: g.telegram_chat_id,
        baleChatId: g.bale_chat_id,
        status: g.status,
        createdAt: g.created_at,
        updatedAt: g.updated_at,
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async detail(tenantId: string, id: string) {
    const greenhouse = await this.prisma.greenhouse.findFirst({
      where: { id, tenant_id: tenantId, deleted_at: null },
      include: {
        _count: {
          select: { stock_ins: true, inventory_balances: true, sale_items: true },
        },
      },
    });
    if (!greenhouse) {
      throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'گلخانه یافت نشد' });
    }
    return greenhouse;
  }

  async create(tenantId: string, dto: any) {
    const existing = await this.prisma.greenhouse.findFirst({
      where: { tenant_id: tenantId, deleted_at: null, name: dto.name.trim() },
      select: { id: true },
    });
    if (existing) {
      throw new BadRequestException({
        code: 'RESOURCE_CONFLICT',
        message_fa: 'گلخانه‌ای با این نام قبلاً ثبت شده است',
      });
    }

    const greenhouse = await this.prisma.greenhouse.create({
      data: {
        tenant_id: tenantId,
        name: dto.name.trim(),
        contact_name: dto.contactName?.trim() ?? null,
        phone: dto.phone?.trim() ?? null,
        telegram_chat_id: dto.telegramChatId?.trim() ?? null,
        bale_chat_id: dto.baleChatId?.trim() ?? null,
        status: dto.status ?? 'active',
      },
    });

    return { id: greenhouse.id, name: greenhouse.name };
  }

  async update(tenantId: string, id: string, dto: any) {
    await this.detail(tenantId, id);

    const greenhouse = await this.prisma.greenhouse.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        contact_name: dto.contactName?.trim() ?? undefined,
        phone: dto.phone?.trim() ?? undefined,
        telegram_chat_id: dto.telegramChatId?.trim() ?? undefined,
        bale_chat_id: dto.baleChatId?.trim() ?? undefined,
        status: dto.status ?? undefined,
      },
    });

    return { id: greenhouse.id, name: greenhouse.name };
  }

  async remove(tenantId: string, id: string) {
    await this.detail(tenantId, id);
    await this.prisma.greenhouse.update({
      where: { id },
      data: { deleted_at: new Date(), status: 'inactive' },
    });
    return { ok: true };
  }
}
