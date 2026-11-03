import { Matches } from 'class-validator';

export class ForgotPasswordSmsDto {
  @Matches(/^09\d{9}$/, { message: 'شماره موبایل معتبر نیست' })
  mobile!: string;
}

export class ResetPasswordSmsDto {
  @Matches(/^09\d{9}$/, { message: 'شماره موبایل معتبر نیست' })
  mobile!: string;

  @Matches(/^\d{4,8}$/, { message: 'کد تأیید معتبر نیست' })
  code!: string;

  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/, {
    message: 'رمز جدید باید حداقل ۸ کاراکتر و شامل حرف کوچک، حرف بزرگ و عدد باشد',
  })
  newPassword!: string;
}
