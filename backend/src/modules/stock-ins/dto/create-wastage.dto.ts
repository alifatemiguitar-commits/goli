import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateWastageDto {
  @IsUUID()
  productId!: string;

  @IsOptional()
  @IsUUID()
  greenhouseId?: string;

  @IsNumber()
  @Min(0.001)
  qty!: number;

  @IsDateString()
  wastageDate!: string;

  @IsOptional()
  @IsString()
  reason?: string;
}
