import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateCreditPaymentDto {
  @IsUUID()
  customerId!: string;

  @IsNumber()
  @Min(1)
  amount!: number;

  @IsDateString()
  paymentDate!: string;

  @IsEnum(['cash', 'card', 'transfer', 'check'])
  paymentMethod!: 'cash' | 'card' | 'transfer' | 'check';

  @IsOptional()
  @IsString()
  notes?: string;
}
