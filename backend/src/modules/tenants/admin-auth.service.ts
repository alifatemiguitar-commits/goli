import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(login: string, password: string, ip?: string) {
    const key = login.toLowerCase().trim();

    const admin = await this.prisma.platformAdmin.findFirst({
      where: {
        OR: [{ email: key }, { mobile: key }],
      },
    });

    // پاسخ یکسان برای عدم وجود یا رمز اشتباه (جلوگیری از user enumeration)
    if (!admin || admin.status !== 'active') {
      throw new UnauthorizedException({
        code: 'AUTH_INVALID_CREDENTIALS',
        message_fa: 'نام کاربری یا رمز عبور اشتباه است',
      });
    }

    const ok = await argon2.verify(admin.password_hash, password);
    if (!ok) {
      throw new UnauthorizedException({
        code: 'AUTH_INVALID_CREDENTIALS',
        message_fa: 'نام کاربری یا رمز عبور اشتباه است',
      });
    }

    await this.prisma.platformAdmin.update({
      where: { id: admin.id },
      data: { last_login_at: new Date() },
    });

    await this.prisma.auditLog.create({
      data: {
        tenant_id: null,
        actor_user_id: null,
        action: 'platform_admin.login',
        entity_type: 'platform_admin',
        entity_id: admin.id,
        ip_address: ip ?? null,
      },
    });

    const token = await this.jwt.signAsync(
      { sub: admin.id, email: admin.email, type: 'platform_admin' },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '8h' },
    );

    return {
      admin: { id: admin.id, email: admin.email, displayName: admin.display_name },
      accessToken: token,
    };
  }
}
