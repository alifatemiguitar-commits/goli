import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

/**
 * ZarinPal Gateway Service
 * sandbox: https://sandbox.zarinpal.com/pg/v4/payment
 * production: https://payment.zarinpal.com/pg/v4/payment
 */
@Injectable()
export class ZarinpalService {
  private readonly logger = new Logger(ZarinpalService.name);

  private get baseUrl(): string {
    const sandbox = process.env.ZARINPAL_SANDBOX !== 'false';
    return sandbox
      ? 'https://sandbox.zarinpal.com/pg/v4/payment'
      : 'https://payment.zarinpal.com/pg/v4/payment';
  }

  private get startPayBase(): string {
    const sandbox = process.env.ZARINPAL_SANDBOX !== 'false';
    return sandbox
      ? 'https://sandbox.zarinpal.com/pg/StartPay'
      : 'https://payment.zarinpal.com/pg/StartPay';
  }

  private get merchantId(): string {
    const id = process.env.ZARINPAL_MERCHANT_ID;
    if (!id) throw new Error('ZARINPAL_MERCHANT_ID is not set');
    return id;
  }

  async requestPayment(input: {
    amount: number;
    description: string;
    metadata?: Record<string, string>;
  }): Promise<{ authority: string; redirectUrl: string }> {
    const res = await axios.post(
      `${this.baseUrl}/request.json`,
      {
        merchant_id: this.merchantId,
        amount: input.amount, // ریال
        callback_url: process.env.ZARINPAL_CALLBACK_URL,
        description: input.description,
        metadata: input.metadata,
      },
      { timeout: 15_000 },
    );

    const data = res.data?.data;
    if (!data?.authority) {
      this.logger.error('ZarinPal request failed', res.data);
      throw new Error('ZARINPAL_REQUEST_FAILED');
    }

    return {
      authority: data.authority,
      redirectUrl: `${this.startPayBase}/${data.authority}`,
    };
  }

  async verifyPayment(input: {
    authority: string;
    amount: number;
  }): Promise<{ refId: string } | null> {
    try {
      const res = await axios.post(
        `${this.baseUrl}/verify.json`,
        {
          merchant_id: this.merchantId,
          amount: input.amount,
          authority: input.authority,
        },
        { timeout: 15_000 },
      );

      const data = res.data?.data;
      if (data?.code === 100 || data?.code === 101) {
        return { refId: String(data.ref_id) };
      }
      this.logger.warn('ZarinPal verify rejected', res.data);
      return null;
    } catch (e) {
      this.logger.error('ZarinPal verify error', e);
      return null;
    }
  }
}
