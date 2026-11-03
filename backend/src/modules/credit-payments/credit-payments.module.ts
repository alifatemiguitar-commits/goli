import { Module } from '@nestjs/common';
import { CreditPaymentsController } from './credit-payments.controller';
import { CreditPaymentsService } from './credit-payments.service';
import { CustomersModule } from '../customers/customers.module';

@Module({
  imports: [CustomersModule],
  controllers: [CreditPaymentsController],
  providers: [CreditPaymentsService],
  exports: [CreditPaymentsService],
})
export class CreditPaymentsModule {}
