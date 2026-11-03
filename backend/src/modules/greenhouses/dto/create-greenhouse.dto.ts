import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateGreenhouseDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  contactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  telegramChatId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  baleChatId?: string;

  @IsOptional()
  @IsEnum(['active', 'inactive'])
  status?: 'active' | 'inactive';
}
