import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCardReaderDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  serialNo?: string;
}

export class CreateBankCardDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  maskedPan?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankName?: string;
}

export class ToggleActiveDto {
  @IsBoolean()
  isActive!: boolean;
}
