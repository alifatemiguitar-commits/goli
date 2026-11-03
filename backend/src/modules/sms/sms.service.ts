import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * SMS Service — نسخه اول با provider پیش‌فرض console
 * بعداً با کاوه‌نگار/پنل ایرانی جایگزین می‌شود؛ فقط متد sendOtp را تغییر بده.
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async sendOtp(input: {
    mobile: string;
    code: string;
    tenantId?: string;
    userId?: string;
    templateCode?: string;
  }): Promise<void> {
    const record = await this.prisma.smsMessage.create({
      data: {
        tenant_id: input.tenantId ?? null,
        user_id: input.userId ?? null,
        mobile: input.mobile,
        template_code: input.templateCode ?? 'otp_reset_password',
        payload_json: { code: input.code },
        status: 'queued',
      },
    });

    const provider = process.env.SMS_PROVIDER || 'console';

    try {
      if (provider === 'console') {
        this.logger.log(
          `[SMS:console] به ${input.mobile} → کد: ${input.code}`,
        );
      }
      // TODO: provider واقعی (kavenegar و غیره) اینجا اضافه می‌شود
      // else if (provider === 'kavenegar') { ... }

      await this.prisma.smsMessage.update({
        where: { id: record.id },
        data: { status: 'sent', sent_at: new Date() },
      });
    } catch (e) {
      await this.prisma.smsMessage.update({
        where: { id: record.id },
        data: {
          status: 'failed',
          provider_response: { error: String(e) },
        },
      });
      throw e;
    }
  }
}
