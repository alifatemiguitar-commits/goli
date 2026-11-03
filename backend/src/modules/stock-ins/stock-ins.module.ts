import { Module } from '@nestjs/common';
import { StockInsController } from './stock-ins.controller';
import { StockInsService } from './stock-ins.service';

@Module({
  controllers: [StockInsController],
  providers: [StockInsService],
  exports: [StockInsService],
})
export class StockInsModule {}
