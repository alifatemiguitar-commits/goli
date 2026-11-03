import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    tenantId: string,
    input: { page: number; pageSize: number; q?: string; isActive?: string },
  ) {
    const { page, pageSize, q, isActive } = input;
    const where: any = { tenant_id: tenantId, deleted_at: null };
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { sku: { contains: q, mode: 'insensitive' } },
        { category: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (isActive === 'true') where.is_active = true;
    if (isActive === 'false') where.is_active = false;

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      items: rows.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        unit: p.unit,
        category: p.category,
        isActive: p.is_active,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async detail(tenantId: string, id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, tenant_id: tenantId, deleted_at: null },
      include: { _count: { select: { stock_in_items: true, sale_items: true } } },
    });
    if (!product) {
      throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'محصول یافت نشد' });
    }
    return product;
  }

  async create(tenantId: string, dto: any) {
    if (dto.sku) {
      const exists = await this.prisma.product.findFirst({
        where: { tenant_id: tenantId, deleted_at: null, sku: dto.sku.trim() },
        select: { id: true },
      });
      if (exists) {
        throw new BadRequestException({
          code: 'RESOURCE_CONFLICT',
          message_fa: 'محصولی با این کد قبلاً ثبت شده است',
        });
      }
    }

    const product = await this.prisma.product.create({
      data: {
        tenant_id: tenantId,
        name: dto.name.trim(),
        sku: dto.sku?.trim() ?? null,
        unit: dto.unit.trim(),
        category: dto.category?.trim() ?? null,
        is_active: dto.isActive ?? true,
      },
    });

    return { id: product.id, name: product.name };
  }

  async update(tenantId: string, id: string, dto: any) {
    await this.detail(tenantId, id);

    if (dto.sku) {
      const exists = await this.prisma.product.findFirst({
        where: {
          tenant_id: tenantId,
          deleted_at: null,
          sku: dto.sku.trim(),
          id: { not: id },
        },
        select: { id: true },
      });
      if (exists) {
        throw new BadRequestException({
          code: 'RESOURCE_CONFLICT',
          message_fa: 'محصولی با این کد قبلاً ثبت شده است',
        });
      }
    }

    const product = await this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        sku: dto.sku === undefined ? undefined : dto.sku?.trim() || null,
        unit: dto.unit?.trim(),
        category: dto.category === undefined ? undefined : dto.category?.trim() || null,
        is_active: dto.isActive ?? undefined,
      },
    });

    return { id: product.id, name: product.name };
  }

  async remove(tenantId: string, id: string) {
    await this.detail(tenantId, id);
    await this.prisma.product.update({
      where: { id },
      data: { deleted_at: new Date(), is_active: false },
    });
    return { ok: true };
  }
}
