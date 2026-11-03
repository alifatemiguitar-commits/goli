import { IsString, MinLength } from 'class-validator';

export class LoginDto {
  /** ایمیل یا موبایل */
  @IsString()
  @MinLength(3, { message: 'ایمیل یا شماره موبایل را وارد کنید' })
  login!: string;

  @IsString()
  @MinLength(1, { message: 'رمز عبور را وارد کنید' })
  password!: string;
}
