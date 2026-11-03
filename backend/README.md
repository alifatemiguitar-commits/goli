# SaaS حسابداری فروش گل و گیاه — Backend کامل (مرحلهٔ ۸، نسخهٔ نهایی بک‌اند)

Backend کامل و آمادهٔ استقرار: **NestJS + Prisma + PostgreSQL**

این نسخه تمام ماژول‌های عملیاتی را دارد:

| ماژول | مسیر API | فیچرگیت | توضیح |
|---|---|---|---|
| احراز هویت | `/api/v1/auth/*` | — | ثبت‌نام + trial ۷ روزه، ورود با ایمیل/موبایل، refresh rotation، ریست رمز با SMS |
| پنل سوپرادمین | `/api/v1/admin/*` | — | ورود مدیرکل، لیست tenantها، تعلیق/فعال‌سازی، override فیچر، impersonation |
| پلن‌ها و پرداخت | `/api/v1/plans` ، `/api/v1/subscriptions/*` ، `/api/v1/payments/zarinpal/verify` | — | checkout زرین‌پال + فعال‌سازی خودکار اشتراک |
| کاربران | `/api/v1/users` | `user_management.enabled` | ساخت کاربر داخلی با نقش و سقف `max_users` پلن |
| گلخانه‌ها | `/api/v1/greenhouses` | `greenhouses.enabled` | CRUD کامل |
| محصولات | `/api/v1/products` | `products.enabled` | CRUD کامل |
| ورود گل و خرابی | `/api/v1/stock-ins` ، `/api/v1/wastages` | `stockin.enabled` | ثبت تراکنشی + به‌روزرسانی موجودی با قفل سطری |
| موجودی انبار | `/api/v1/inventory` | `inventory.enabled` | لیست، خلاصه ارزش انبار، خروجی CSV (پشت `excel_export.enabled`) |
| فروش | `/api/v1/sale-invoices` | `sales.enabled` | فاکتور با split-payment، کاهش موجودی، بدهی نسیه، data-scope فروشنده |
| مشتریان | `/api/v1/customers` | `allcustomers.enabled` | CRUD + موجودی بدهی + سابقه خرید |
| دریافت نسیه | `/api/v1/credit-payments` | `credit.enabled` | کاهش بدهی تراکنشی |
| چک‌ها | `/api/v1/checks` | `checks.enabled` | ثبت + تغییر وضعیت (received/deposited/cleared/bounced/returned) |
| کرایه حمل | `/api/v1/transport-costs` | `transport.enabled` | ثبت روزانه |
| کارتخوان/کارت | `/api/v1/card-readers` ، `/api/v1/bank-cards` | `cardreaders.enabled` | مدیریت دستگاه‌ها |
| گزارش‌ها | `/api/v1/reports/*` | `accounting.enabled` / `reports.basic` / `reports.advanced` | حسابداری روزانه، بستن صندوق، خلاصه فروش، پرفروش‌ها، فروش به تفکیک فروشنده |

## زنجیرهٔ امنیتی (۶ گارد روی همهٔ مسیرهای عملیاتی)

```
JwtAuthGuard → TenantStatusGuard → SubscriptionGuard → FeatureGuard → PermissionGuard → DataScopeGuard
```

- **TenantStatus**: tenant تعلیق‌شده/بسته‌شده → 403
- **Subscription**: trial منقضی یا اشتراک تمام‌شده → 403 (به‌جز مسیرهای billing)
- **Feature**: فیچر خاموش در پلن یا override سوپرادمین → 403
- **Permission**: owner همه‌کاره؛ بقیه با نقش + override کاربر (deny غلبه دارد)
- **DataScope**: فروشنده با `sale.scopeOwn` فقط فاکتورهای خودش، با `sale.scopeToday` فقط فاکتورهای امروز

## راه‌اندازی (قدم‌به‌قدم)

```bash
# ۱) نصب وابستگی‌ها
npm install

# ۲) ساخت فایل تنظیمات
cp .env.example .env
#    سپس داخل .env این موارد را پر کن:
#    - DATABASE_URL (آدرس دیتابیس PostgreSQL)
#    - JWT_ACCESS_SECRET و JWT_REFRESH_SECRET (دو رشته تصادفی طولانی و متفاوت)
#    - SUPERADMIN_EMAIL و SUPERADMIN_PASSWORD (ایمیل و رمز ورود خودت به پنل مدیرکل)
#    - ZARINPAL_MERCHANT_ID (کد مرچنت ۳۶ رقمی زرین‌پال)
#    - ZARINPAL_CALLBACK_URL=https://دامنه-تو.com/api/v1/payments/zarinpal/verify

# ۳) ساخت جداول دیتابیس (به همین ترتیب)
psql "$DATABASE_URL" -f migrations/0001_types_core.sql
psql "$DATABASE_URL" -f migrations/0002_auth_access.sql
psql "$DATABASE_URL" -f migrations/0003_billing.sql
psql "$DATABASE_URL" -f migrations/0004_business.sql
psql "$DATABASE_URL" -f migrations/0005_logs_advanced.sql

# ۴) ساخت Prisma Client و پرکردن داده‌های اولیه (پلن‌ها، پرمیشن‌ها، سوپرادمین)
npx prisma generate
npm run seed

# ۵) اجرا
npm run start:dev     # حالت توسعه
# یا برای سرور واقعی:
npm run build && npm run start:prod
```

تست سلامت: `GET http://localhost:3000/api/v1/health`

## جریان‌های کلیدی

**ثبت‌نام** → `POST /api/v1/auth/register`
```json
{ "storeName": "گلستان", "ownerName": "علی", "email": "a@b.com",
  "mobile": "09123456789", "password": "StrongPass123", "acceptTerms": true }
```
خروجی: tenant با وضعیت trialing + کاربر owner + اشتراک trial ۷ روزه + توکن‌ها.

**خرید پلن** → `POST /api/v1/subscriptions/checkout` با `{ "planCode": "pro" }` → برمی‌گرداند `redirectUrl` به درگاه زرین‌پال. بعد از پرداخت، callback به `/api/v1/payments/zarinpal/verify` می‌آید و اشتراک خودکار فعال می‌شود (idempotent).

**ورود سوپرادمین (خودت)** → `POST /api/v1/admin/auth/login` با `{ "login": "ایمیلی که در .env گذاشتی", "password": "..." }` → توکن مدیرکل می‌گیری و با آن به `/api/v1/admin/tenants` دسترسی داری.

**ثبت فاکتور فروش** → `POST /api/v1/sale-invoices`:
- مجموع `payments` باید دقیقاً برابر مبلغ فاکتور باشد وگرنه ۴۰۰
- موجودی هر قلم با قفل سطری کم می‌شود؛ کمبود موجودی → `INSUFFICIENT_INVENTORY`
- پرداخت `credit` بدون مشتری ممکن نیست و سقف اعتبار (`credit_limit`) چک می‌شود
- حذف فاکتور → برگشت خودکار موجودی و بدهی

**ریست رمز با SMS** → `POST /api/v1/auth/forgot-password/sms` سپس `POST /api/v1/auth/reset-password/sms`. کد ۶ رقمی ۱۲۰ ثانیه اعتبار دارد و پس از تغییر رمز، همهٔ نشست‌ها revoke می‌شوند. (پیش‌فرض `SMS_PROVIDER=console` کد را در لاگ چاپ می‌کند — برای اتصال به کاوه‌نگار/قاصدک فقط سرویس `sms.service.ts` را وصل کن.)

## قوانین امنیتی پیاده‌شده
- هش رمز با **Argon2**
- Access token کوتاه‌عمر + refresh token با rotation و تشخیص reuse
- Lockout ورود: ۵ تلاش ناموفق → قفل ۱۰ دقیقه
- تعلیق tenant از پنل مدیرکل → revoke خودکار همهٔ نشست‌های آن فروشگاه
- Throttle روی مسیرهای حساس (login/register/forgot/admin login)
- helmet + CORS + ValidationPipe سراسری + خروجی یکدست `{ success, data, error }`
- موجودی و بدهی با تراکنش + قفل سطری (`FOR UPDATE`) — امن برای صدها کاربر همزمان

## ادامهٔ مسیر
- **فرانت‌اند**: رابط کاربری فارسی/RTL (پنل فروشگاه + پنل مدیرکل) — این بک‌اند آمادهٔ اتصال است.
- **استقرار**: Docker / Nginx / SSL و اتصال دامنه.
- **سرویس SMS واقعی**: وصل‌کردن کاوه‌نگار یا قاصدک به `sms.service.ts`.
