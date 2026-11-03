import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateBankCardDto, CreateCardReaderDto } from './dto/payment-devices.dto';

@Injectable()
export class PaymentDevicesService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- کارتخوان‌ها ----------
  listCardReaders(tenantId: string) {
    return this.prisma.cardReader.findMany({
      where: { tenant_id: tenantId },
      orderBy: { created_at: 'desc' },
    });
  }

  async createCardReader(tenantId: string, dto: CreateCardReaderDto) {
    const reader = await this.prisma.cardReader.create({
      data: {
        tenant_id: tenantId,
        name: dto.name.trim(),
        bank_name: dto.bankName?.trim() ?? null,
        serial_no: dto.serialNo?.trim() ?? null,
      },
    });
    return { id: reader.id, name: reader.name };
  }

  async toggleCardReader(tenantId: string, id: string, isActive: boolean) {
    const reader = await this.prisma.cardReader.findFirst({
      where: { id, tenant_id: tenantId },
    });
    if (!reader) {
      throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'کارتخوان یافت نشد' });
    }
    await this.prisma.cardReader.update({ where: { id }, data: { is_active: isActive } });
    return { ok: true };
  }

  // ---------- کارت‌های بانکی ----------
  listBankCards(tenantId: string) {
    return this.prisma.bankCard.findMany({
      where: { tenant_id: tenantId },
      orderBy: { created_at: 'desc' },
    });
  }

  async createBankCard(tenantId: string, dto: CreateBankCardDto) {
    const card = await this.prisma.bankCard.create({
      data: {
        tenant_id: tenantId,
        title: dto.title.trim(),
        masked_pan: dto.maskedPan?.trim() ?? null,
        bank_name: dto.bankName?.trim() ?? null,
      },
    });
    return { id: card.id, title: card.title };
  }

  async toggleBankCard(tenantId: string, id: string, isActive: boolean) {
    const card = await this.prisma.bankCard.findFirst({
      where: { id, tenant_id: tenantId },
    });
    if (!card) {
      throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message_fa: 'کارت بانکی یافت نشد' });
    }
    await this.prisma.bankCard.update({ where: { id }, data: { is_active: isActive } });
    return { ok: true };
  }
}
