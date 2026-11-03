import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly features: FeatureFlagsService,
  ) {}

  async list(tenantId: string, input: { page: number; pageSize: number; q?: string }) {
    const { page, pageSize, q } = input;
    const where: any = { tenant_id: tenantId, deleted_at: null };
    if (q) {
      where.OR = [
        { display_name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { mobile: { contains: q } },
      ];
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          display_name: true,
          email: true,
          mobile: true,
          status: true,
          is_owner: true,
          last_login_at: true,
          created_at: true,
          user_roles: {
            include: { role: { select: { name: true, slug: true } } },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: rows.map((u) => ({
        id: u.id,
        displayName: u.display_name,
        email: u.email,
        mobile: u.mobile,
        status: u.status,
        isOwner: u.is_owner,
        lastLoginAt: u.last_login_at,
        createdAt: u.created_at,
        roles: u.user_roles.map((ur) => ur.role.name),
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async create(tenantId: string, dto: any) {
    // بررسی سقف کاربران
    const maxUsers = await this.features.resolveNumericLimit(tenantId, 'max_users');
    if (maxUsers >= 0) {
      const count = await this.prisma.user.count({
        where: { tenant_id: tenantId, deleted_at: null },
      });
      if (count >= maxUsers) {
        throw new BadRequestException({
          code: 'LIMIT_EXCEEDED',
          message_fa: `سقف تعداد کاربران در پلن فعلی (${maxUsers}) پر شده است. برای افزودن کاربر جدید، پلن را ارتقا دهید.`,
        });
      }
    }

    const email = dto.email?.toLowerCase().trim();
    const mobile = dto.mobile?.trim();
    if (!email && !mobile) {
      throw new BadRequestException({
        code: 'IDENTITY_REQUIRED',
        message_fa: 'حداقل یکی از ایمیل یا موبایل الزامی است',
      });
    }

    const passwordHash = await argon2.hash(dto.password);

    const user = await this.prisma.user.create({
      data: {
        tenant_id: tenantId,
        display_name: dto.displayName,
        email: email ?? null,
        mobile: mobile ?? null,
        password_hash: passwordHash,
        status: 'active',
        greenhouse_id: dto.greenhouseId ?? null,
      },
    });

    // هویت‌ها
    if (email) {
      await this.prisma.userIdentity.create({
        data: { user_id: user.id, identity_type: 'email', identity_value: email },
      });
    }
    if (mobile) {
      await this.prisma.userIdentity.create({
        data: { user_id: user.id, identity_type: 'mobile', identity_value: mobile },
      });
    }

    // اتصال نقش‌ها
    if (dto.roleIds?.length) {
      for (const roleId of dto.roleIds) {
        const role = await this.prisma.role.findFirst({
          where: { id: roleId, tenant_id: tenantId },
        });
        if (!role) continue;
        await this.prisma.userRole.create({
          data: { user_id: user.id, role_id: roleId },
        });
      }
    }

    return { id: user.id, displayName: user.display_name };
  }
}
