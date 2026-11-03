import { Body, Controller, Get, Ip, Post, Headers, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import {
  ForgotPasswordSmsDto,
  ResetPasswordSmsDto,
} from './dto/forgot-password.dto';
import {
  CurrentUser,
  Public,
  ResponseMessage,
  RequestContextUser,
} from '../../shared/decorators/auth.decorators';
import { JwtAuthGuard } from '../../shared/guards/jwt-auth.guard';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly features: FeatureFlagsService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  @ResponseMessage('حساب با موفقیت ایجاد شد و دورهٔ آزمایشی ۷ روزه فعال شد')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  login(@Body() dto: LoginDto, @Ip() ip: string) {
    return this.auth.login(dto, ip);
  }

  @Public()
  @Post('refresh')
  refresh(
    @Body() dto: RefreshTokenDto,
    @Ip() ip: string,
    @Headers('user-agent') ua: string,
  ) {
    return this.auth.refresh(dto.refreshToken, ip, ua);
  }

  @Public()
  @Post('logout')
  @ResponseMessage('با موفقیت خارج شدید')
  logout(@Body() dto: RefreshTokenDto) {
    return this.auth.logout(dto.refreshToken);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('forgot-password/sms')
  @ResponseMessage('اگر حسابی با این شماره وجود داشته باشد، کد برای آن ارسال می‌شود')
  forgotPassword(@Body() dto: ForgotPasswordSmsDto, @Ip() ip: string) {
    return this.auth.forgotPasswordSms(dto, ip);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('reset-password/sms')
  @ResponseMessage('رمز عبور با موفقیت تغییر کرد؛ لطفاً دوباره وارد شوید')
  resetPassword(@Body() dto: ResetPasswordSmsDto) {
    return this.auth.resetPasswordSms(dto);
  }

  /** پروفایل کاربر جاری + فیچرها */
  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@CurrentUser() user: RequestContextUser) {
    const features = await this.features.resolveAll(user.tenantId);
    return { user, features };
  }
}
