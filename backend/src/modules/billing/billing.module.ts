import { Module } from '@nestjs/common';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { ZarinpalService } from './zarinpal.service';

@Module({
  controllers: [BillingController],
  providers: [BillingService, ZarinpalService],
  exports: [BillingService],
})
export class BillingModule {}
