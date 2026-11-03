import { Body, Controller, Ip, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsString, MinLength } from 'class-validator';
import { AdminAuthService } from './admin-auth.service';
import { Public, ResponseMessage } from '../../shared/decorators/auth.decorators';

class AdminLoginDto {
  @IsString()
  login!: string; // ایمیل یا موبایل سوپرادمین

  @IsString()
  @MinLength(8)
  password!: string;
}

@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly adminAuth: AdminAuthService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @ResponseMessage('خوش آمدید')
  login(@Body() dto: AdminLoginDto, @Ip() ip: string) {
    return this.adminAuth.login(dto.login, dto.password, ip);
  }
}
