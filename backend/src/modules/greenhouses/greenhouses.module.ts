import { Module } from '@nestjs/common';
import { GreenhousesController } from './greenhouses.controller';
import { GreenhousesService } from './greenhouses.service';

@Module({
  controllers: [GreenhousesController],
  providers: [GreenhousesService],
  exports: [GreenhousesService],
})
export class GreenhousesModule {}
