import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class SaleItemDto {
  @IsUUID()
  productId!: string;

  @IsOptional()
  @IsUUID()
  greenhouseId?: string;

  @IsNumber()
  @Min(0.001)
  qty!: number;

  @IsNumber()
  @Min(0)
  unitPrice!: number;
}

export class PaymentSplitDto {
  @IsEnum(['cash', 'card', 'transfer', 'credit', 'check'])
  paymentMethod!: 'cash' | 'card' | 'transfer' | 'credit' | 'check';

  @IsNumber()
  @Min(1)
  amount!: number;

  @IsOptional()
  @IsUUID()
  cardReaderId?: string;

  @IsOptional()
  @IsUUID()
  bankCardId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  referenceNo?: string;
}

export class CreateSaleInvoiceDto {
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsDateString()
  invoiceDate!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SaleItemDto)
  items!: SaleItemDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PaymentSplitDto)
  payments!: PaymentSplitDto[];
}
