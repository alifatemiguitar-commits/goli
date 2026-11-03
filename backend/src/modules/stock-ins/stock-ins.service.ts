import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateStockInDto } from './dto/create-stock-in.dto';
import { CreateWastageDto } from './dto/create-wastage.dto';

@Injectable()
export class StockInsService {
  constructor(private readonly prisma: PrismaService) {}

  // ------------------------------------------------------------
  // لیست ورودی‌ها
  // ------------------------------------------------------------
  async list(
    tenantId: string,
    input: { page: number; pageSize: number; greenhouseId?: string; from?: string; to?: string },
  ) {
    const { page, pageSize, greenhouseId, from, to } = input;
    const where: any = { tenant_id: tenantId };
    if (greenhouseId) where.greenhouse_id = greenhouseId;
    if (from || to) {
      where.entry_date = {};
      if (from) where.entry_date.gte = new Date(from);
      if (to) where.entry_date.lte = new Date(to);
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.stockIn.findMany({
        where,
        orderBy: [{ entry_date: 'desc' }, { created_at: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          greenhouse: { select: { id: true, name: true } },
          items: { include: { product: { select: { id: true, name: true, unit: true } } } },
        },
      }),
      this.prisma.stockIn.count({ where }),
    ]);

    return {
      items: rows.map((s) => ({
        id: s.id,
        greenhouse: s.greenhouse,
        entryDate: s.entry_date,
        entryTime: s.entry_time,
        description: s.description,
        items: s.items.map((i) => ({
          id: i.id,
          product: i.product,
          qty: Number(i.qty),
          unitCost: Number(i.unit_cost),
          totalCost: Number(i.qty) * Number(i.unit_cost),
          notes: i.notes,
        })),
        totalQty: s.items.reduce((acc, i) => acc + Number(i.qty), 0),
        totalCost: s.items.reduce((acc, i) => acc + Number(i.qty) * Number(i.unit_cost), 0),
        createdAt: s.created_at,
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async detail(tenantId: string, id: string) {
    const stockIn = await this.prisma.stockIn.findFirst({
      where: { id, tenant_id: tenantId },
      include: {
        greenhouse: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, unit: true } } } },
      },
    });
    if (!stockIn) {
      throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'رکورد ورود گل یافت نشد' });
    }
    return stockIn;
  }

  // ------------------------------------------------------------
  // ثبت ورود گل + افزایش موجودی (تراکنش اتمیک + میانگین موزون)
  // ------------------------------------------------------------
  async create(tenantId: string, userId: string, dto: CreateStockInDto) {
    const greenhouse = await this.prisma.greenhouse.findFirst({
      where: { id: dto.greenhouseId, tenant_id: tenantId, deleted_at: null, status: 'active' },
      select: { id: true },
    });
    if (!greenhouse) {
      throw new BadRequestException({ code: 'BUSINESS_RULE_VIOLATION', message_fa: 'گلخانه معتبر نیست یا غیرفعال است' });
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

    const result = await this.prisma.$transaction(async (tx) => {
      const stockIn = await tx.stockIn.create({
        data: {
          tenant_id: tenantId,
          greenhouse_id: dto.greenhouseId,
          entry_date: new Date(dto.entryDate),
          description: dto.description ?? null,
          created_by: userId,
          items: {
            create: dto.items.map((i) => ({
              product_id: i.productId,
              qty: new Prisma.Decimal(i.qty),
              unit_cost: new Prisma.Decimal(i.unitCost),
              notes: i.notes ?? null,
            })),
          },
        },
      });

      // به‌روزرسانی موجودی با قفل سطری (جلوگیری از race condition با ۲۰۰ کاربر همزمان)
      for (const item of dto.items) {
        await this.applyInventoryDelta(
          tx,
          tenantId,
          item.productId,
          dto.greenhouseId,
          new Prisma.Decimal(item.qty),
          new Prisma.Decimal(item.unitCost),
        );
      }

      await tx.auditLog.create({
        data: {
          tenant_id: tenantId,
          actor_user_id: userId,
          action: 'stockin.created',
          entity_type: 'stock_in',
          entity_id: stockIn.id,
          after_json: { greenhouseId: dto.greenhouseId, itemCount: dto.items.length },
        },
      });

      return stockIn;
    });

    return { id: result.id };
  }

  // ------------------------------------------------------------
  // حذف ورود گل + برگشت موجودی
  // ------------------------------------------------------------
  async remove(tenantId: string, userId: string, id: string) {
    const stockIn = await this.detail(tenantId, id);

    await this.prisma.$transaction(async (tx) => {
      for (const item of stockIn.items) {
        // برگشت موجودی — موجودی نباید منفی شود
        await this.applyInventoryDelta(
          tx,
          tenantId,
          item.product_id,
          stockIn.greenhouse_id,
          new Prisma.Decimal(item.qty).neg(),
        );
      }

      await tx.stockInItem.deleteMany({ where: { stock_in_id: id } });
      await tx.stockIn.delete({ where: { id } });

      await tx.auditLog.create({
        data: {
          tenant_id: tenantId,
          actor_user_id: userId,
          action: 'stockin.deleted',
          entity_type: 'stock_in',
          entity_id: id,
        },
      });
    });

    return { ok: true };
  }

  // ------------------------------------------------------------
  // ثبت خرابی + کاهش موجودی
  // ------------------------------------------------------------
  async createWastage(tenantId: string, userId: string, dto: CreateWastageDto) {
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, tenant_id: tenantId, deleted_at: null },
      select: { id: true },
    });
    if (!product) {
      throw new BadRequestException({ code: 'BUSINESS_RULE_VIOLATION', message_fa: 'محصول معتبر نیست' });
    }

    const wastage = await this.prisma.$transaction(async (tx) => {
      const w = await tx.wastage.create({
        data: {
          tenant_id: tenantId,
          product_id: dto.productId,
          greenhouse_id: dto.greenhouseId ?? null,
          qty: new Prisma.Decimal(dto.qty),
          wastage_date: new Date(dto.wastageDate),
          reason: dto.reason ?? null,
          created_by: userId,
        },
      });

      await this.applyInventoryDelta(
        tx,
        tenantId,
        dto.productId,
        dto.greenhouseId ?? null,
        new Prisma.Decimal(dto.qty).neg(),
      );

      await tx.auditLog.create({
        data: {
          tenant_id: tenantId,
          actor_user_id: userId,
          action: 'wastage.created',
          entity_type: 'wastage',
          entity_id: w.id,
          after_json: { productId: dto.productId, qty: dto.qty },
        },
      });

      return w;
    });

    return { id: wastage.id };
  }

  async listWastages(
    tenantId: string,
    input: { page: number; pageSize: number; from?: string; to?: string },
  ) {
    const { page, pageSize, from, to } = input;
    const where: any = { tenant_id: tenantId };
    if (from || to) {
      where.wastage_date = {};
      if (from) where.wastage_date.gte = new Date(from);
      if (to) where.wastage_date.lte = new Date(to);
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.wastage.findMany({
        where,
        orderBy: [{ wastage_date: 'desc' }, { created_at: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          product: { select: { id: true, name: true, unit: true } },
          greenhouse: { select: { id: true, name: true } },
        },
      }),
      this.prisma.wastage.count({ where }),
    ]);

    return {
      items: rows.map((w) => ({
        id: w.id,
        product: w.product,
        greenhouse: w.greenhouse,
        qty: Number(w.qty),
        wastageDate: w.wastage_date,
        reason: w.reason,
        createdAt: w.created_at,
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  // ------------------------------------------------------------
  // هستهٔ به‌روزرسانی موجودی با قفل سطری
  // delta مثبت = ورود (با unitCost برای میانگین موزون)
  // delta منفی = خروج/خرابی (موجودی نباید منفی شود)
  // ------------------------------------------------------------
  private async applyInventoryDelta(
    tx: Prisma.TransactionClient,
    tenantId: string,
    productId: string,
    greenhouseId: string | null,
    delta: Prisma.Decimal,
    unitCost?: Prisma.Decimal,
  ) {
    // یافتن یا ساخت ردیف موجودی؛ سپس قفل سطری با FOR UPDATE
    // نکته: چون greenhouse_id nullable است، unique constraint با NULL
    // در Postgres جلوی تکرار را نمی‌گیرد؛ پس مسیر find-or-create داخل
    // همان تراکنش انجام می‌شود و در برخورد همزمان، با re-select ادامه می‌دهیم.
    let rows = await tx.$queryRaw<
      { id: string; qty_on_hand: Prisma.Decimal; avg_cost: Prisma.Decimal }[]
    >`
      SELECT id, qty_on_hand, avg_cost
      FROM inventory_balances
      WHERE tenant_id = ${tenantId}::uuid
        AND product_id = ${productId}::uuid
        AND ${greenhouseId === null ? Prisma.sql`greenhouse_id IS NULL` : Prisma.sql`greenhouse_id = ${greenhouseId}::uuid`}
      FOR UPDATE
    `;

    if (rows.length === 0) {
      try {
        await tx.inventoryBalance.create({
          data: {
            tenant_id: tenantId,
            product_id: productId,
            greenhouse_id: greenhouseId,
            qty_on_hand: new Prisma.Decimal(0),
            avg_cost: new Prisma.Decimal(0),
          },
        });
      } catch {
        // برخورد همزمان هنگام ساخت ردیف — نادیده می‌گیریم و دوباره می‌خوانیم
      }
      rows = await tx.$queryRaw<
        { id: string; qty_on_hand: Prisma.Decimal; avg_cost: Prisma.Decimal }[]
      >`
        SELECT id, qty_on_hand, avg_cost
        FROM inventory_balances
        WHERE tenant_id = ${tenantId}::uuid
          AND product_id = ${productId}::uuid
          AND ${greenhouseId === null ? Prisma.sql`greenhouse_id IS NULL` : Prisma.sql`greenhouse_id = ${greenhouseId}::uuid`}
        FOR UPDATE
      `;
      if (rows.length === 0) {
        throw new BadRequestException({
          code: 'BUSINESS_RULE_VIOLATION',
          message_fa: 'خطا در به‌روزرسانی موجودی',
        });
      }
    }

    const balance = rows[0];
    const currentQty = new Prisma.Decimal(balance.qty_on_hand);
    const currentAvg = new Prisma.Decimal(balance.avg_cost);
    const newQty = currentQty.plus(delta);

    if (newQty.lt(0)) {
      throw new BadRequestException({
        code: 'INSUFFICIENT_INVENTORY',
        message_fa: 'موجودی کافی نیست؛ این عملیات باعث منفی شدن موجودی می‌شود',
        details: { productId, currentQty: currentQty.toString(), requested: delta.abs().toString() },
      });
    }

    // میانگین موزون فقط هنگام ورود با قیمت
    let newAvg = currentAvg;
    if (delta.gt(0) && unitCost !== undefined && newQty.gt(0)) {
      const currentValue = currentQty.mul(currentAvg);
      const addedValue = delta.mul(unitCost);
      newAvg = currentValue.plus(addedValue).div(newQty);
    }

    await tx.inventoryBalance.update({
      where: { id: balance.id },
      data: { qty_on_hand: newQty, avg_cost: newAvg },
    });
  }
}
