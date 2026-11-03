import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { randomInt } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { SmsService } from '../sms/sms.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import {
  ForgotPasswordSmsDto,
  ResetPasswordSmsDto,
} from './dto/forgot-password.dto';

const MAX_LOGIN_ATTEMPTS = Number(process.env.MAX_LOGIN_ATTEMPTS || 5);
const LOCKOUT_MS = Number(process.env.LOCKOUT_MINUTES || 10) * 60 * 1000;
const OTP_TTL_SECONDS = Number(process.env.SMS_OTP_TTL_SECONDS || 120);
const OTP_LENGTH = Number(process.env.SMS_OTP_LENGTH || 6);
const TRIAL_DAYS = Number(process.env.TRIAL_DAYS || 7);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly features: FeatureFlagsService,
    private readonly sms: SmsService,
  ) {}

  // ------------------------------------------------------------
  // ثبت‌نام tenant + owner + trial
  // ------------------------------------------------------------
  async register(dto: RegisterDto) {
    if (!dto.acceptTerms) {
      throw new BadRequestException({
        code: 'TERMS_NOT_ACCEPTED',
        message_fa: 'پذیرش قوانین استفاده الزامی است',
      });
    }
    if (!dto.email && !dto.mobile) {
      throw new BadRequestException({
        code: 'IDENTITY_REQUIRED',
        message_fa: 'حداقل یکی از ایمیل یا شماره موبایل را وارد کنید',
      });
    }

    const email = dto.email?.toLowerCase().trim();
    const mobile = dto.mobile?.trim();

    // یکتایی هویت در کل پلتفرم (طبق user_identities)
    if (email) {
      const exists = await this.prisma.userIdentity.findFirst({
        where: { identity_type: 'email', identity_value: email },
      });
      if (exists) {
        throw new ConflictException({
          code: 'EMAIL_TAKEN',
          message_fa: 'این ایمیل قبلاً ثبت شده است',
        });
      }
    }
    if (mobile) {
      const exists = await this.prisma.userIdentity.findFirst({
        where: { identity_type: 'mobile', identity_value: mobile },
      });
      if (exists) {
        throw new ConflictException({
          code: 'MOBILE_TAKEN',
          message_fa: 'این شماره موبایل قبلاً ثبت شده است',
        });
      }
    }

    const passwordHash = await argon2.hash(dto.password);
    const slug = await this.generateUniqueSlug(dto.storeName);
    const now = new Date();
    const trialEnds = new Date(now.getTime() + TRIAL_DAYS * 24 * 3600 * 1000);

    const result = await this.prisma.$transaction(async (tx) => {
      // 1) tenant
      const tenant = await tx.tenant.create({
        data: {
          slug,
          store_name: dto.storeName,
          owner_name: dto.ownerName,
          status: 'trialing',
          trial_ends_at: trialEnds,
          profile: { create: {} },
          settings: { create: {} },
        },
      });

      // 2) trial grant (یک‌بار)
      await tx.trialGrant.create({
        data: {
          tenant_id: tenant.id,
          starts_at: now,
          ends_at: trialEnds,
          reason: 'signup_trial',
        },
      });

      // 3) owner user
      const owner = await tx.user.create({
        data: {
          tenant_id: tenant.id,
          display_name: dto.ownerName,
          email: email ?? null,
          mobile: mobile ?? null,
          password_hash: passwordHash,
          is_owner: true,
          status: 'active',
        },
      });

      // 4) identities
      if (email) {
        await tx.userIdentity.create({
          data: { user_id: owner.id, identity_type: 'email', identity_value: email },
        });
      }
      if (mobile) {
        await tx.userIdentity.create({
          data: { user_id: owner.id, identity_type: 'mobile', identity_value: mobile },
        });
      }

      // 5) نقش‌های پیش‌فرض
      const allPerms = await tx.permission.findMany({
        select: { id: true, key: true },
      });
      const permIdByKey = new Map(allPerms.map((p) => [p.key, p.id]));

      const templates = this.getRoleTemplates();
      for (const tpl of templates) {
        const role = await tx.role.create({
          data: {
            tenant_id: tenant.id,
            name: tpl.name,
            slug: tpl.slug,
            is_system: true,
            description: tpl.description,
          },
        });
        const keys =
          tpl.permissions === 'ALL' ? [...permIdByKey.keys()] : tpl.permissions;
        for (const key of keys) {
          const pid = permIdByKey.get(key);
          if (pid) {
            await tx.rolePermission.create({
              data: { role_id: role.id, permission_id: pid },
            });
          }
        }
        if (tpl.slug === 'owner') {
          await tx.userRole.create({
            data: { user_id: owner.id, role_id: role.id },
          });
        }
      }

      // 6) اشتراک trial + snapshot فیچرها
      const trialPlan = await tx.plan.findUniqueOrThrow({
        where: { code: 'trial' },
      });
      const subscription = await tx.subscription.create({
        data: {
          tenant_id: tenant.id,
          plan_id: trialPlan.id,
          status: 'trialing',
          starts_at: now,
          trial_ends_at: trialEnds,
        },
      });
      const planFeatures = await tx.planFeature.findMany({
        where: { plan_id: trialPlan.id },
      });
      for (const f of planFeatures) {
        await tx.subscriptionItem.create({
          data: {
            subscription_id: subscription.id,
            feature_key: f.feature_key,
            resolved_value: f.feature_value,
          },
        });
      }

      return { tenant, owner };
    });

    const tokens = await this.issueTokens({
      userId: result.owner.id,
      tenantId: result.tenant.id,
      isOwner: true,
      email,
      mobile,
    });

    return {
      tenant: {
        id: result.tenant.id,
        storeName: result.tenant.store_name,
        status: result.tenant.status,
        trialEndsAt: result.tenant.trial_ends_at,
      },
      user: {
        id: result.owner.id,
        displayName: result.owner.display_name,
        isOwner: true,
      },
      tokens,
    };
  }

  // ------------------------------------------------------------
  // ورود با ایمیل یا موبایل
  // ------------------------------------------------------------
  async login(dto: LoginDto, ip?: string) {
    const loginKey = dto.login.toLowerCase().trim();

    // lockout
    const remain = await this.getLockoutRemaining(loginKey);
    if (remain > 0) {
      throw new ForbiddenException({
        code: 'AUTH_LOCKED_OUT',
        message_fa: `به دلیل تلاش‌های ناموفق، ورود موقتاً قفل شده. ${Math.ceil(
          remain / 60000,
        )} دقیقهٔ دیگر دوباره تلاش کنید.`,
      });
    }

    const identity = await this.prisma.userIdentity.findFirst({
      where: {
        OR: [
          { identity_type: 'email', identity_value: loginKey },
          { identity_type: 'mobile', identity_value: dto.login.trim() },
        ],
      },
      include: { user: { include: { tenant: true } } },
    });

    const fail = async () => {
      await this.registerFailedLogin(loginKey, ip);
      throw new UnauthorizedException({
        code: 'AUTH_INVALID_CREDENTIALS',
        message_fa: 'نام کاربری یا رمز عبور نادرست است',
      });
    };

    if (!identity || !identity.user || identity.user.deleted_at) {
      return fail();
    }

    const user = identity.user;
    const ok = await argon2.verify(user.password_hash, dto.password);
    if (!ok) return fail();

    if (user.status !== 'active') {
      throw new ForbiddenException({
        code: 'USER_DISABLED',
        message_fa: 'حساب کاربری شما غیرفعال شده است',
      });
    }
    if (user.tenant.status === 'suspended') {
      throw new ForbiddenException({
        code: 'TENANT_SUSPENDED',
        message_fa: 'این حساب تعلیق شده است. با پشتیبانی تماس بگیرید.',
      });
    }
    if (user.tenant.status === 'closed') {
      throw new ForbiddenException({
        code: 'TENANT_CLOSED',
        message_fa: 'این حساب بسته شده است.',
      });
    }

    await this.clearLoginAttempts(loginKey, user.tenant_id, ip, true);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { last_login_at: new Date() },
    });

    const [features, permissions] = await Promise.all([
      this.features.resolveAll(user.tenant_id),
      user.is_owner
        ? Promise.resolve(null)
        : this.getEffectivePermissions(user.id),
    ]);

    const tokens = await this.issueTokens({
      userId: user.id,
      tenantId: user.tenant_id,
      isOwner: user.is_owner,
      email: user.email,
      mobile: user.mobile,
    });

    return {
      user: {
        id: user.id,
        displayName: user.display_name,
        isOwner: user.is_owner,
      },
      tenant: {
        id: user.tenant_id,
        storeName: user.tenant.store_name,
        status: user.tenant.status,
      },
      access: {
        features,
        permissions: user.is_owner ? 'ALL' : [...(permissions ?? [])],
      },
      tokens,
    };
  }

  // ------------------------------------------------------------
  // تمدید نشست (refresh token rotation)
  // ------------------------------------------------------------
  async refresh(refreshToken: string, ip?: string, userAgent?: string) {
    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET,
      });
    } catch {
      throw new UnauthorizedException({
        code: 'AUTH_TOKEN_INVALID',
        message_fa: 'نشست نامعتبر است، دوباره وارد شوید',
      });
    }

    const session = await this.prisma.authSession.findUnique({
      where: { id: payload.sid },
    });
    if (
      !session ||
      session.revoked_at ||
      session.expires_at < new Date()
    ) {
      throw new UnauthorizedException({
        code: 'AUTH_SESSION_REVOKED',
        message_fa: 'نشست منقضی یا باطل شده است',
      });
    }

    const tokenHash = await argon2.hash(refreshToken);
    const valid = await argon2
      .verify(session.refresh_token_hash, refreshToken)
      .catch(() => false);
    if (!valid) {
      // احتمال reuse → کل نشست باطل می‌شود
      await this.prisma.authSession.update({
        where: { id: session.id },
        data: { revoked_at: new Date() },
      });
      throw new UnauthorizedException({
        code: 'AUTH_TOKEN_REUSE_DETECTED',
        message_fa: 'نشست شما به دلایل امنیتی باطل شد، دوباره وارد شوید',
      });
    }
    void tokenHash;

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: session.user_id },
    });

    return this.issueTokens(
      {
        userId: user.id,
        tenantId: user.tenant_id,
        isOwner: user.is_owner,
        email: user.email,
        mobile: user.mobile,
      },
      session.id,
      ip,
      userAgent,
    );
  }

  // ------------------------------------------------------------
  // خروج
  // ------------------------------------------------------------
  async logout(refreshToken: string) {
    try {
      const payload: any = await this.jwt.verifyAsync(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET,
      });
      if (payload?.sid) {
        await this.prisma.authSession.updateMany({
          where: { id: payload.sid, revoked_at: null },
          data: { revoked_at: new Date() },
        });
      }
    } catch {
      // حتی اگر توکن نامعتبر بود، خروج موفق گزارش می‌شود
    }
    return { loggedOut: true };
  }

  // ------------------------------------------------------------
  // فراموشی رمز با SMS
  // ------------------------------------------------------------
  async forgotPasswordSms(dto: ForgotPasswordSmsDto, ip?: string) {
    const mobile = dto.mobile.trim();

    const identity = await this.prisma.userIdentity.findFirst({
      where: { identity_type: 'mobile', identity_value: mobile },
      include: { user: true },
    });

    // پاسخ عمومی — وجود حساب افشا نمی‌شود
    if (!identity || !identity.user || identity.user.deleted_at) {
      return { sent: true };
    }

    // محدودیت ارسال مجدد: هر ۶۰ ثانیه حداکثر یک‌بار
    const recent = await this.prisma.passwordResetSmsToken.findFirst({
      where: {
        user_id: identity.user.id,
        created_at: { gt: new Date(Date.now() - 60_000) },
      },
    });
    if (recent) {
      throw new ForbiddenException({
        code: 'RATE_LIMITED',
        message_fa: 'لطفاً کمی صبر کنید و دوباره درخواست ارسال کد بدهید',
      });
    }

    const code = this.generateOtp();
    const codeHash = await argon2.hash(code);

    await this.prisma.passwordResetSmsToken.create({
      data: {
        user_id: identity.user.id,
        mobile,
        code_hash: codeHash,
        expires_at: new Date(Date.now() + OTP_TTL_SECONDS * 1000),
        request_ip: ip ?? null,
      },
    });

    await this.sms.sendOtp({
      mobile,
      code,
      tenantId: identity.user.tenant_id,
      userId: identity.user.id,
      templateCode: 'otp_reset_password',
    });

    return { sent: true };
  }

  // ------------------------------------------------------------
  // ریست رمز با کد پیامکی
  // ------------------------------------------------------------
  async resetPasswordSms(dto: ResetPasswordSmsDto) {
    const mobile = dto.mobile.trim();

    const identity = await this.prisma.userIdentity.findFirst({
      where: { identity_type: 'mobile', identity_value: mobile },
      include: { user: true },
    });
    if (!identity || !identity.user) {
      throw new BadRequestException({
        code: 'OTP_INVALID',
        message_fa: 'کد وارد شده معتبر نیست یا منقضی شده است',
      });
    }

    const token = await this.prisma.passwordResetSmsToken.findFirst({
      where: {
        user_id: identity.user.id,
        mobile,
        used_at: null,
        expires_at: { gt: new Date() },
      },
      orderBy: { created_at: 'desc' },
    });

    const codeOk =
      token && (await argon2.verify(token.code_hash, dto.code).catch(() => false));
    if (!token || !codeOk) {
      throw new BadRequestException({
        code: 'OTP_INVALID',
        message_fa: 'کد وارد شده معتبر نیست یا منقضی شده است',
      });
    }

    const newHash = await argon2.hash(dto.newPassword);

    await this.prisma.$transaction([
      // مصرف کد
      this.prisma.passwordResetSmsToken.update({
        where: { id: token.id },
        data: { used_at: new Date() },
      }),
      // تغییر رمز
      this.prisma.user.update({
        where: { id: identity.user.id },
        data: { password_hash: newHash },
      }),
      // باطل کردن همه نشست‌ها
      this.prisma.authSession.updateMany({
        where: { user_id: identity.user.id, revoked_at: null },
        data: { revoked_at: new Date() },
      }),
      // audit
      this.prisma.auditLog.create({
        data: {
          tenant_id: identity.user.tenant_id,
          actor_user_id: identity.user.id,
          action: 'password.reset',
          entity_type: 'user',
          entity_id: identity.user.id,
        },
      }),
    ]);

    return { reset: true };
  }

  // ------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------

  private async issueTokens(
    input: {
      userId: string;
      tenantId: string;
      isOwner: boolean;
      email?: string | null;
      mobile?: string | null;
    },
    existingSessionId?: string,
    ip?: string,
    userAgent?: string,
  ) {
    const accessTtl = Number(process.env.JWT_ACCESS_TTL || 900);
    const refreshTtl = Number(process.env.JWT_REFRESH_TTL || 2592000);

    // نشست جدید یا چرخش نشست قبلی
    let sessionId = existingSessionId;
    if (!sessionId) {
      const session = await this.prisma.authSession.create({
        data: {
          user_id: input.userId,
          tenant_id: input.tenantId,
          refresh_token_hash: 'PENDING',
          expires_at: new Date(Date.now() + refreshTtl * 1000),
          ip_address: ip ?? null,
          user_agent: userAgent ?? null,
        },
      });
      sessionId = session.id;
    } else {
      await this.prisma.authSession.update({
        where: { id: sessionId },
        data: {
          expires_at: new Date(Date.now() + refreshTtl * 1000),
          last_seen_at: new Date(),
        },
      });
    }

    const refreshPayload = {
      sub: input.userId,
      sid: sessionId,
      tid: input.tenantId,
    };
    const refreshToken = await this.jwt.signAsync(refreshPayload, {
      secret: process.env.JWT_REFRESH_SECRET,
      expiresIn: refreshTtl,
    });

    await this.prisma.authSession.update({
      where: { id: sessionId },
      data: { refresh_token_hash: await argon2.hash(refreshToken) },
    });

    const accessToken = await this.jwt.signAsync(
      {
        sub: input.userId,
        tid: input.tenantId,
        own: input.isOwner,
        email: input.email,
        mobile: input.mobile,
      },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: accessTtl },
    );

    return { accessToken, refreshToken };
  }

  private generateOtp(): string {
    const min = Math.pow(10, OTP_LENGTH - 1);
    const max = Math.pow(10, OTP_LENGTH) - 1;
    return String(randomInt(min, max));
  }

  private async generateUniqueSlug(storeName: string): Promise<string> {
    const base =
      storeName
        .trim()
        .replace(/\s+/g, '-')
        .replace(/[^\p{L}\p{N}-]/gu, '')
        .slice(0, 40)
        .toLowerCase() || 'store';

    for (let i = 0; i < 20; i++) {
      const candidate = i === 0 ? base : `${base}-${randomInt(1000, 9999)}`;
      const exists = await this.prisma.tenant.findUnique({
        where: { slug: candidate },
      });
      if (!exists) return candidate;
    }
    return `${base}-${Date.now()}`;
  }

  // ---------- lockout ----------
  private async getLockoutRemaining(loginKey: string): Promise<number> {
    const since = new Date(Date.now() - LOCKOUT_MS);
    const fails = await this.prisma.loginAttempt.count({
      where: { login_key: loginKey, success: false, attempted_at: { gt: since } },
    });
    if (fails >= MAX_LOGIN_ATTEMPTS) {
      const lastFail = await this.prisma.loginAttempt.findFirst({
        where: { login_key: loginKey, success: false },
        orderBy: { attempted_at: 'desc' },
      });
      if (lastFail) {
        const unlockAt = lastFail.attempted_at.getTime() + LOCKOUT_MS;
        return Math.max(0, unlockAt - Date.now());
      }
    }
    return 0;
  }

  private async registerFailedLogin(loginKey: string, ip?: string) {
    await this.prisma.loginAttempt.create({
      data: { login_key: loginKey, ip_address: ip ?? null, success: false },
    });
  }

  private async clearLoginAttempts(
    loginKey: string,
    tenantId: string,
    ip?: string,
    success = false,
  ) {
    await this.prisma.loginAttempt.create({
      data: {
        tenant_id: tenantId,
        login_key: loginKey,
        ip_address: ip ?? null,
        success,
      },
    });
  }

  private async getEffectivePermissions(userId: string): Promise<Set<string>> {
    const rolePerms = await this.prisma.$queryRaw<{ key: string }[]>`
      SELECT DISTINCT p.key
      FROM user_roles ur
      JOIN role_permissions rp ON rp.role_id = ur.role_id
      JOIN permissions p ON p.id = rp.permission_id
      WHERE ur.user_id = ${userId}::uuid
    `;
    const effective = new Set(rolePerms.map((r) => r.key));

    const overrides = await this.prisma.$queryRaw<{ key: string; effect: string }[]>`
      SELECT p.key, up.effect
      FROM user_permissions up
      JOIN permissions p ON p.id = up.permission_id
      WHERE up.user_id = ${userId}::uuid
    `;
    for (const o of overrides) {
      if (o.effect === 'deny') effective.delete(o.key);
      else effective.add(o.key);
    }
    return effective;
  }

  private getRoleTemplates() {
    return [
      { slug: 'owner', name: 'مالک', description: 'دسترسی کامل', permissions: 'ALL' as const },
      {
        slug: 'accountant',
        name: 'حسابدار',
        description: 'گزارش‌ها، حسابداری، مشتریان، دریافت نسیه و چک‌ها',
        permissions: [
          'greenhouse.view', 'product.view', 'stockin.view', 'inventory.view',
          'sale.view', 'sale.create', 'sale.print',
          'customer.view', 'customer.manage', 'customer.viewDebt',
          'creditpayment.create', 'check.view', 'check.manage',
          'accounting.view', 'accounting.print',
          'report.view', 'report.sellers', 'search.use',
        ],
      },
      {
        slug: 'seller',
        name: 'فروشنده',
        description: 'ثبت و چاپ فاکتور، محدود به فاکتورهای خودش',
        permissions: [
          'product.view', 'inventory.view',
          'sale.view', 'sale.create', 'sale.print', 'sale.scopeOwn',
          'customer.view', 'search.use',
        ],
      },
      {
        slug: 'greenhouse_operator',
        name: 'اپراتور گلخانه',
        description: 'ثبت ورود گل، خرابی و مشاهده موجودی',
        permissions: [
          'greenhouse.view', 'product.view',
          'stockin.view', 'stockin.create', 'wastage.manage',
          'inventory.view',
        ],
      },
    ];
  }
}
