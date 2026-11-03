import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class RegisterDto {
  @IsString()
  @MinLength(3, { message: 'نام فروشگاه حداقل ۳ کاراکتر باشد' })
  @MaxLength(200)
  storeName!: string;

  @IsString()
  @MinLength(3, { message: 'نام مالک حداقل ۳ کاراکتر باشد' })
  @MaxLength(150)
  ownerName!: string;

  @IsOptional()
  @IsEmail({}, { message: 'ایمیل معتبر نیست' })
  email?: string;

  @IsOptional()
  @Matches(/^09\d{9}$/, { message: 'شماره موبایل باید با 09 شروع شود و ۱۱ رقم باشد' })
  mobile?: string;

  @IsString()
  @MinLength(8, { message: 'رمز عبور حداقل ۸ کاراکتر باشد' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message: 'رمز عبور باید شامل حرف کوچک، حرف بزرگ و عدد باشد',
  })
  password!: string;

  @IsBoolean({ message: 'پذیرش قوانین الزامی است' })
  acceptTerms!: boolean;
}
