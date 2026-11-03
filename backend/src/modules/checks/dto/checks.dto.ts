import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCheckDto {
  @IsUUID()
  customerId!: string;

  @IsNumber()
  @Min(1)
  amount!: number;

  @IsDateString()
  dueDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  serialNo?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateCheckStatusDto {
  @IsEnum(['received', 'deposited', 'cleared', 'bounced', 'returned'])
  status!: 'received' | 'deposited' | 'cleared' | 'bounced' | 'returned';

  @IsOptional()
  @IsString()
  notes?: string;
}
