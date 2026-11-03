/**
 * ============================================================
 * Stage 6.1 — Seed Script (کامل و قابل اجرا)
 * - Permissionها (استخراج‌شده از فایل HTML فعلی)
 * - پلن‌ها و فیچرهای هر پلن (طبق ماتریس مرحله ۴)
 * - Role Templateهای پیش‌فرض + نگاشت Permission به هر نقش
 * - تابع ساخت Tenant جدید (برای استفاده در سرویس ثبت‌نام)
 *
 * اجرا: npx ts-node prisma/seed.ts
 * نیاز: npm i -D ts-node typescript && npm i @prisma/client argon2
 * ============================================================
 */

import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

// ------------------------------------------------------------
// 1) Permissionها — دقیقاً از PERMISSION_GROUPS فایل فعلی
// ------------------------------------------------------------
const PERMISSIONS: { key: string; module: string; action: string; description: string }[] = [
  // گلخانه‌ها
  { key: 'greenhouse.view',        module: 'greenhouse', action: 'view',   description: 'مشاهده گلخانه‌ها' },
  { key: 'greenhouse.create',      module: 'greenhouse', action: 'create', description: 'افزودن گلخانه' },
  { key: 'greenhouse.edit',        module: 'greenhouse', action: 'edit',   description: 'ویرایش گلخانه' },
  { key: 'greenhouse.delete',      module: 'greenhouse', action: 'delete', description: 'حذف گلخانه' },

  // محصولات
  { key: 'product.view',           module: 'product', action: 'view',   description: 'مشاهده محصولات' },
  { key: 'product.manage',         module: 'product', action: 'manage', description: 'مدیریت محصولات (افزودن/ویرایش/حذف)' },

  // ورود گل / خرابی
  { key: 'stockin.view',           module: 'stockin', action: 'view',   description: 'مشاهده ورود گل' },
  { key: 'stockin.create',         module: 'stockin', action: 'create', description: 'ثبت ورود گل' },
  { key: 'stockin.edit',           module: 'stockin', action: 'edit',   description: 'ویرایش ورود گل' },
  { key: 'stockin.delete',         module: 'stockin', action: 'delete', description: 'حذف ورود گل' },
  { key: 'wastage.manage',         module: 'wastage', action: 'manage', description: 'مدیریت خرابی' },

  // موجودی
  { key: 'inventory.view',         module: 'inventory', action: 'view',   description: 'مشاهده موجودی' },
  { key: 'inventory.export',       module: 'inventory', action: 'export', description: 'خروجی اکسل موجودی' },

  // فروش
  { key: 'sale.view',              module: 'sale', action: 'view',       description: 'مشاهده فاکتورها' },
  { key: 'sale.create',            module: 'sale', action: 'create',     description: 'ثبت فاکتور' },
  { key: 'sale.edit',              module: 'sale', action: 'edit',       description: 'ویرایش فاکتور' },
  { key: 'sale.delete',            module: 'sale', action: 'delete',     description: 'حذف فاکتور' },
  { key: 'sale.print',             module: 'sale', action: 'print',      description: 'چاپ فاکتور' },
  { key: 'sale.scopeToday',        module: 'sale', action: 'scope_today', description: 'محدود به فاکتورهای امروز' },
  { key: 'sale.scopeOwn',          module: 'sale', action: 'scope_own',   description: 'محدود به فاکتورهای خودش' },

  // کرایه حمل‌ونقل
  { key: 'transport.manage',       module: 'transport', action: 'manage', description: 'مدیریت کرایه حمل‌ونقل' },

  // کارتخوان‌ها
  { key: 'cardreader.manage',      module: 'cardreader', action: 'manage', description: 'مدیریت کارتخوان‌ها' },

  // مشتریان
  { key: 'customer.view',          module: 'customer', action: 'view',      description: 'مشاهده مشتریان' },
  { key: 'customer.manage',        module: 'customer', action: 'manage',    description: 'مدیریت مشتریان' },
  { key: 'customer.viewDebt',      module: 'customer', action: 'view_debt', description: 'مشاهده بدهی مشتری' },

  // دریافت نسیه
  { key: 'creditpayment.create',   module: 'creditpayment', action: 'create', description: 'ثبت دریافت نسیه' },
  { key: 'creditpayment.delete',   module: 'creditpayment', action: 'delete', description: 'حذف دریافت نسیه' },

  // چک‌ها
  { key: 'check.view',             module: 'check', action: 'view',   description: 'مشاهده چک‌ها' },
  { key: 'check.manage',           module: 'check', action: 'manage', description: 'مدیریت وضعیت چک' },

  // حسابداری روزانه
  { key: 'accounting.view',        module: 'accounting', action: 'view',  description: 'مشاهده حسابداری روزانه' },
  { key: 'accounting.print',       module: 'accounting', action: 'print', description: 'چاپ تسویه' },

  // گزارش‌ها
  { key: 'report.view',            module: 'report', action: 'view',      description: 'مشاهده گزارش‌ها' },
  { key: 'report.export',          module: 'report', action: 'export',    description: 'خروجی گزارش' },
  { key: 'report.insights',        module: 'report', action: 'insights',  description: 'تحلیل هوشمند' },
  { key: 'report.sellers',         module: 'report', action: 'sellers',   description: 'گزارش فروش تفکیک فروشنده' },

  // جستجو
  { key: 'search.use',             module: 'search', action: 'use', description: 'استفاده از جستجو' },

  // تنظیمات
  { key: 'settings.manage',        module: 'settings', action: 'manage', description: 'تنظیمات عمومی' },
  { key: 'settings.backup',        module: 'settings', action: 'backup', description: 'پشتیبان‌گیری' },
  { key: 'settings.users',         module: 'settings', action: 'users',  description: 'مدیریت کاربران و دسترسی' },
];

// ------------------------------------------------------------
// 2) Role Templates — نگاشت نقش به Permissionها
// ------------------------------------------------------------
const ROLE_TEMPLATES: { slug: string; name: string; description: string; permissions: string[] | 'ALL' }[] = [
  {
    slug: 'owner',
    name: 'مالک',
    description: 'دسترسی کامل به همهٔ ماژول‌ها',
    permissions: 'ALL',
  },
  {
    slug: 'accountant',
    name: 'حسابدار',
    description: 'گزارش‌ها، حسابداری، مشتریان، دریافت نسیه و چک‌ها',
    permissions: [
      'greenhouse.view', 'product.view', 'stockin.view', 'inventory.view',
      'sale.view', 'sale.create', 'sale.print',
      'customer.view', 'customer.manage', 'customer.viewDebt',
      'creditpayment.create',
      'check.view', 'check.manage',
      'accounting.view', 'accounting.print',
      'report.view', 'report.sellers',
      'search.use',
    ],
  },
  {
    slug: 'seller',
    name: 'فروشنده',
    description: 'ثبت و چاپ فاکتور، مشاهده مشتری، محدود به فاکتورهای خودش',
    permissions: [
      'product.view', 'inventory.view',
      'sale.view', 'sale.create', 'sale.print', 'sale.scopeOwn',
      'customer.view',
      'search.use',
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

// ------------------------------------------------------------
// 3) پلن‌ها و فیچرها — طبق ماتریس مرحله ۴
// ------------------------------------------------------------
const PLANS: {
  code: string; name: string; billingPeriod: 'monthly' | 'yearly' | 'lifetime';
  priceAmount: number; sortOrder: number;
}[] = [
  { code: 'trial',      name: 'آزمایشی',  billingPeriod: 'lifetime', priceAmount: 0,        sortOrder: 0 },
  { code: 'basic',      name: 'پایه',     billingPeriod: 'monthly',  priceAmount: 990000,   sortOrder: 1 },
  { code: 'pro',        name: 'حرفه‌ای',  billingPeriod: 'monthly',  priceAmount: 2490000,  sortOrder: 2 },
  { code: 'enterprise', name: 'سازمانی',  billingPeriod: 'yearly',   priceAmount: 0,        sortOrder: 3 },
];

// فیچرها: value همیشه string ذخیره می‌شود ('true'/'false' یا عدد)
const BASE_FEATURES = { on: 'true', off: 'false' };

const PLAN_FEATURES: Record<string, Record<string, string>> = {
  trial: {
    'dashboard.enabled': BASE_FEATURES.on,
    'greenhouses.enabled': BASE_FEATURES.on,
    'products.enabled': BASE_FEATURES.on,
    'stockin.enabled': BASE_FEATURES.on,
    'inventory.enabled': BASE_FEATURES.on,
    'sales.enabled': BASE_FEATURES.on,
    'transport.enabled': BASE_FEATURES.off,
    'cardreaders.enabled': BASE_FEATURES.off,
    'allcustomers.enabled': BASE_FEATURES.on,
    'credit.enabled': BASE_FEATURES.off,
    'checks.enabled': BASE_FEATURES.off,
    'accounting.enabled': BASE_FEATURES.off,
    'reports.basic': BASE_FEATURES.on,
    'reports.advanced': BASE_FEATURES.off,
    'reports.seller_breakdown': BASE_FEATURES.off,
    'search.enabled': BASE_FEATURES.off,
    'excel_export.enabled': BASE_FEATURES.off,
    'user_management.enabled': BASE_FEATURES.on,
    'custom_roles.enabled': BASE_FEATURES.off,
    'sms_reset.enabled': BASE_FEATURES.on,
    'api_access.enabled': BASE_FEATURES.off,
    'priority_support.enabled': BASE_FEATURES.off,
    'audit_log_view.enabled': BASE_FEATURES.off,
    // limits
    'max_users': '1',
    'max_greenhouses': '2',
    'max_monthly_invoices': '100',
    'max_products': '50',
    'max_customers': '100',
    'max_report_history_days': '7',
    'max_export_per_day': '1',
  },
  basic: {
    'dashboard.enabled': BASE_FEATURES.on,
    'greenhouses.enabled': BASE_FEATURES.on,
    'products.enabled': BASE_FEATURES.on,
    'stockin.enabled': BASE_FEATURES.on,
    'inventory.enabled': BASE_FEATURES.on,
    'sales.enabled': BASE_FEATURES.on,
    'transport.enabled': BASE_FEATURES.on,
    'cardreaders.enabled': BASE_FEATURES.on,
    'allcustomers.enabled': BASE_FEATURES.on,
    'credit.enabled': BASE_FEATURES.on,
    'checks.enabled': BASE_FEATURES.off,
    'accounting.enabled': BASE_FEATURES.on,
    'reports.basic': BASE_FEATURES.on,
    'reports.advanced': BASE_FEATURES.off,
    'reports.seller_breakdown': BASE_FEATURES.off,
    'search.enabled': BASE_FEATURES.on,
    'excel_export.enabled': BASE_FEATURES.on,
    'user_management.enabled': BASE_FEATURES.on,
    'custom_roles.enabled': BASE_FEATURES.off,
    'sms_reset.enabled': BASE_FEATURES.on,
    'api_access.enabled': BASE_FEATURES.off,
    'priority_support.enabled': BASE_FEATURES.off,
    'audit_log_view.enabled': BASE_FEATURES.off,
    // limits
    'max_users': '3',
    'max_greenhouses': '5',
    'max_monthly_invoices': '1500',
    'max_products': '500',
    'max_customers': '5000',
    'max_report_history_days': '90',
    'max_export_per_day': '10',
  },
  pro: {
    'dashboard.enabled': BASE_FEATURES.on,
    'greenhouses.enabled': BASE_FEATURES.on,
    'products.enabled': BASE_FEATURES.on,
    'stockin.enabled': BASE_FEATURES.on,
    'inventory.enabled': BASE_FEATURES.on,
    'sales.enabled': BASE_FEATURES.on,
    'transport.enabled': BASE_FEATURES.on,
    'cardreaders.enabled': BASE_FEATURES.on,
    'allcustomers.enabled': BASE_FEATURES.on,
    'credit.enabled': BASE_FEATURES.on,
    'checks.enabled': BASE_FEATURES.on,
    'accounting.enabled': BASE_FEATURES.on,
    'reports.basic': BASE_FEATURES.on,
    'reports.advanced': BASE_FEATURES.on,
    'reports.seller_breakdown': BASE_FEATURES.on,
    'search.enabled': BASE_FEATURES.on,
    'excel_export.enabled': BASE_FEATURES.on,
    'user_management.enabled': BASE_FEATURES.on,
    'custom_roles.enabled': BASE_FEATURES.on,
    'sms_reset.enabled': BASE_FEATURES.on,
    'api_access.enabled': BASE_FEATURES.off,
    'priority_support.enabled': BASE_FEATURES.on,
    'audit_log_view.enabled': BASE_FEATURES.on,
    // limits
    'max_users': '10',
    'max_greenhouses': '20',
    'max_monthly_invoices': '10000',
    'max_products': '5000',
    'max_customers': '50000',
    'max_report_history_days': '365',
    'max_export_per_day': '100',
  },
  enterprise: {
    'dashboard.enabled': BASE_FEATURES.on,
    'greenhouses.enabled': BASE_FEATURES.on,
    'products.enabled': BASE_FEATURES.on,
    'stockin.enabled': BASE_FEATURES.on,
    'inventory.enabled': BASE_FEATURES.on,
    'sales.enabled': BASE_FEATURES.on,
    'transport.enabled': BASE_FEATURES.on,
    'cardreaders.enabled': BASE_FEATURES.on,
    'allcustomers.enabled': BASE_FEATURES.on,
    'credit.enabled': BASE_FEATURES.on,
    'checks.enabled': BASE_FEATURES.on,
    'accounting.enabled': BASE_FEATURES.on,
    'reports.basic': BASE_FEATURES.on,
    'reports.advanced': BASE_FEATURES.on,
    'reports.seller_breakdown': BASE_FEATURES.on,
    'search.enabled': BASE_FEATURES.on,
    'excel_export.enabled': BASE_FEATURES.on,
    'user_management.enabled': BASE_FEATURES.on,
    'custom_roles.enabled': BASE_FEATURES.on,
    'sms_reset.enabled': BASE_FEATURES.on,
    'api_access.enabled': BASE_FEATURES.on,
    'priority_support.enabled': BASE_FEATURES.on,
    'audit_log_view.enabled': BASE_FEATURES.on,
    // limits — نامحدود = -1
    'max_users': '-1',
    'max_greenhouses': '-1',
    'max_monthly_invoices': '-1',
    'max_products': '-1',
    'max_customers': '-1',
    'max_report_history_days': '-1',
    'max_export_per_day': '-1',
  },
};

// ------------------------------------------------------------
// 4) Seed: Permissionها
// ------------------------------------------------------------
async function seedPermissions() {
  const map = new Map<string, string>();
  for (const p of PERMISSIONS) {
    const row = await prisma.permission.upsert({
      where: { key: p.key },
      update: { module: p.module, action: p.action, description: p.description },
      create: p,
    });
    map.set(p.key, row.id);
  }
  return map;
}

// ------------------------------------------------------------
// 5) Seed: پلن‌ها و فیچرها
// ------------------------------------------------------------
async function seedPlans() {
  for (const plan of PLANS) {
    const row = await prisma.plan.upsert({
      where: { code: plan.code },
      update: {
        name: plan.name,
        billing_period: plan.billingPeriod,
        price_amount: plan.priceAmount,
        sort_order: plan.sortOrder,
        is_active: true,
      },
      create: {
        code: plan.code,
        name: plan.name,
        billing_period: plan.billingPeriod,
        price_amount: plan.priceAmount,
        sort_order: plan.sortOrder,
        is_active: true,
      },
    });

    const features = PLAN_FEATURES[plan.code] ?? {};
    for (const [key, value] of Object.entries(features)) {
      await prisma.planFeature.upsert({
        where: { plan_id_feature_key: { plan_id: row.id, feature_key: key } },
        update: { feature_value: value },
        create: { plan_id: row.id, feature_key: key, feature_value: value },
      });
    }
  }
}

// ------------------------------------------------------------
// 6) Seed: سوپرادمین پلتفرم
// ------------------------------------------------------------
async function seedSuperAdmin() {
  const email = process.env.SUPERADMIN_EMAIL || 'admin@example.com';
  const password = process.env.SUPERADMIN_PASSWORD || 'ChangeMe!12345';
  const hash = await argon2.hash(password);
  await prisma.platformAdmin.upsert({
    where: { email },
    update: {},
    create: {
      email,
      display_name: 'مدیرکل سامانه',
      password_hash: hash,
      status: 'active',
    },
  });
}

// ------------------------------------------------------------
// 7) تابع ساخت Tenant جدید + Trial + نقش‌های پیش‌فرض
//    این تابع در سرویس ثبت‌نام استفاده می‌شود.
// ------------------------------------------------------------
export async function provisionTenant(input: {
  slug: string;
  storeName: string;
  ownerName: string;
  email?: string;
  mobile?: string;
  passwordHash: string;
}) {
  const now = new Date();
  const trialEnds = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  return prisma.$transaction(async (tx) => {
    // 1) Tenant
    const tenant = await tx.tenant.create({
      data: {
        slug: input.slug,
        store_name: input.storeName,
        owner_name: input.ownerName,
        status: 'trialing',
        trial_ends_at: trialEnds,
        profile: { create: {} },
        settings: { create: {} },
      },
    });

    // 2) Trial grant (یک‌بار)
    await tx.trialGrant.create({
      data: { tenant_id: tenant.id, starts_at: now, ends_at: trialEnds, reason: 'signup_trial' },
    });

    // 3) Owner user
    const owner = await tx.user.create({
      data: {
        tenant_id: tenant.id,
        display_name: input.ownerName,
        email: input.email?.toLowerCase() ?? null,
        mobile: input.mobile ?? null,
        password_hash: input.passwordHash,
        is_owner: true,
        status: 'active',
      },
    });

    // 4) Identities
    if (input.email) {
      await tx.userIdentity.create({
        data: { user_id: owner.id, identity_type: 'email', identity_value: input.email.toLowerCase() },
      });
    }
    if (input.mobile) {
      await tx.userIdentity.create({
        data: { user_id: owner.id, identity_type: 'mobile', identity_value: input.mobile },
      });
    }

    // 5) نقش‌های پیش‌فرض
    const allPerms = await tx.permission.findMany({ select: { id: true, key: true } });
    const permIdByKey = new Map(allPerms.map((p) => [p.key, p.id]));

    for (const tpl of ROLE_TEMPLATES) {
      const role = await tx.role.create({
        data: {
          tenant_id: tenant.id,
          name: tpl.name,
          slug: tpl.slug,
          is_system: true,
          description: tpl.description,
        },
      });

      const keys = tpl.permissions === 'ALL' ? Array.from(permIdByKey.keys()) : tpl.permissions;
      for (const key of keys) {
        const pid = permIdByKey.get(key);
        if (pid) {
          await tx.rolePermission.create({ data: { role_id: role.id, permission_id: pid } });
        }
      }

      // اتصال نقش owner به مالک
      if (tpl.slug === 'owner') {
        await tx.userRole.create({ data: { user_id: owner.id, role_id: role.id } });
      }
    }

    // 6) اشتراک Trial
    const trialPlan = await tx.plan.findUniqueOrThrow({ where: { code: 'trial' } });
    const subscription = await tx.subscription.create({
      data: {
        tenant_id: tenant.id,
        plan_id: trialPlan.id,
        status: 'trialing',
        starts_at: now,
        trial_ends_at: trialEnds,
      },
    });

    // 7) Snapshot فیچرهای پلن Trial
    const trialFeatures = await tx.planFeature.findMany({ where: { plan_id: trialPlan.id } });
    for (const f of trialFeatures) {
      await tx.subscriptionItem.create({
        data: { subscription_id: subscription.id, feature_key: f.feature_key, resolved_value: f.feature_value },
      });
    }

    return { tenant, owner, subscription };
  });
}

// ------------------------------------------------------------
// main
// ------------------------------------------------------------
async function main() {
  console.log('Seeding permissions...');
  await seedPermissions();
  console.log('Seeding plans & features...');
  await seedPlans();
  console.log('Seeding super admin...');
  await seedSuperAdmin();
  console.log('Seed completed.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
