import { Module } from '@nestjs/common';
import { PaymentDevicesController } from './payment-devices.controller';
import { PaymentDevicesService } from './payment-devices.service';

@Module({
  controllers: [PaymentDevicesController],
  providers: [PaymentDevicesService],
  exports: [PaymentDevicesService],
})
export class PaymentDevicesModule {}
