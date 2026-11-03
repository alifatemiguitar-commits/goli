import { Module } from '@nestjs/common';
import { TransportCostsController } from './transport-costs.controller';
import { TransportCostsService } from './transport-costs.service';

@Module({
  controllers: [TransportCostsController],
  providers: [TransportCostsService],
  exports: [TransportCostsService],
})
export class TransportCostsModule {}
