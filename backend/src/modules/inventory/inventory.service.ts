import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * موجودی جاری به تفکیک محصول و گلخانه
   */
  async list(
    tenantId: string,
    input: { page: number; pageSize: number; q?: string; greenhouseId?: string; onlyPositive?: string },
  ) {
    const { page, pageSize, q, greenhouseId, onlyPositive } = input;
    const where: any = { tenant_id: tenantId };
    if (greenhouseId) where.greenhouse_id = greenhouseId;
    if (onlyPositive === 'true') where.qty_on_hand = { gt: 0 };
    if (q) {
      where.product = {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { sku: { contains: q, mode: 'insensitive' } },
        ],
      };
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.inventoryBalance.findMany({
        where,
        orderBy: [{ product: { name: 'asc' } }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          product: { select: { id: true, name: true, sku: true, unit: true, category: true } },
          greenhouse: { select: { id: true, name: true } },
        },
      }),
      this.prisma.inventoryBalance.count({ where }),
    ]);

    return {
      items: rows.map((r) => ({
        id: r.id,
        product: r.product,
        greenhouse: r.greenhouse,
        qtyOnHand: Number(r.qty_on_hand),
        avgCost: Number(r.avg_cost),
        stockValue: Number(r.qty_on_hand) * Number(r.avg_cost),
        updatedAt: r.updated_at,
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  /**
   * خلاصه موجودی: ارزش کل انبار + کم‌موجودی‌ها
   */
  async summary(tenantId: string) {
    const balances = await this.prisma.inventoryBalance.findMany({
      where: { tenant_id: tenantId, qty_on_hand: { gt: 0 } },
      include: { product: { select: { id: true, name: true, unit: true } } },
    });

    const totalStockValue = balances.reduce(
      (acc, b) => acc + Number(b.qty_on_hand) * Number(b.avg_cost),
      0,
    );

    return {
      totalItems: balances.length,
      totalStockValue,
      products: balances.map((b) => ({
        product: b.product,
        qtyOnHand: Number(b.qty_on_hand),
        avgCost: Number(b.avg_cost),
        stockValue: Number(b.qty_on_hand) * Number(b.avg_cost),
      })),
    };
  }

  /**
   * خروجی CSV موجودی (ساده و بدون وابستگی اضافه)
   */
  async exportCsv(tenantId: string) {
    const balances = await this.prisma.inventoryBalance.findMany({
      where: { tenant_id: tenantId },
      include: {
        product: { select: { name: true, sku: true, unit: true } },
        greenhouse: { select: { name: true } },
      },
      orderBy: [{ product: { name: 'asc' } }],
    });

    const header = 'product_name,sku,unit,greenhouse,qty_on_hand,avg_cost,stock_value';
    const lines = balances.map((b) =>
      [
        this.csvEscape(b.product.name),
        this.csvEscape(b.product.sku ?? ''),
        this.csvEscape(b.product.unit),
        this.csvEscape(b.greenhouse?.name ?? ''),
        b.qty_on_hand.toString(),
        b.avg_cost.toString(),
        (Number(b.qty_on_hand) * Number(b.avg_cost)).toString(),
      ].join(','),
    );

    return '\uFEFF' + [header, ...lines].join('\n'); // BOM برای Excel فارسی
  }

  private csvEscape(value: string): string {
    if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
    return value;
  }
}
