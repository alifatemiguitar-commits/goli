#!/usr/bin/env bash
# ============================================================
#  اسکریپت نصب خودکار سامانهٔ حسابداری گل و گیاه
#  اجرا:  bash install.sh
# ============================================================
set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

say()  { echo -e "${GREEN}✅ $1${NC}"; }
info() { echo -e "${YELLOW}ℹ️  $1${NC}"; }
fail() { echo -e "${RED}❌ $1${NC}"; exit 1; }

[ "$(id -u)" != "0" ] && fail "لطفاً با کاربر root اجرا کنید (یا اول sudo -i بزنید)"

echo ""
echo "🌸 نصب سامانهٔ حسابداری گل و گیاه"
echo "=================================="
echo ""

# ---------- ۱) نصب Docker ----------
if ! command -v docker &> /dev/null; then
  info "نصب Docker…"
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
  say "Docker نصب شد"
else
  say "Docker از قبل نصب است"
fi

if ! docker compose version &> /dev/null; then
  fail "پلاگین docker compose پیدا نشد. لطفاً Docker نسخهٔ جدید نصب کنید."
fi

# ---------- ۲) پرسیدن اطلاعات ----------
echo ""
info "چند سؤال کوتاه (با Enter هرکدام را تأیید کنید):"
echo ""

read -rp "۱) دامنهٔ اصلی سایت (مثال: myshop.ir): " DOMAIN
[ -z "$DOMAIN" ] && fail "دامنه الزامی است"

read -rp "۲) ایمیل شما (برای گواهی HTTPS و ورود مدیرکل): " ADMIN_EMAIL
[ -z "$ADMIN_EMAIL" ] && fail "ایمیل الزامی است"

read -rp "۳) رمز عبور مدیرکل پلتفرم (حداقل ۱۰ کاراکتر): " -s ADMIN_PASSWORD
echo ""
[ ${#ADMIN_PASSWORD} -lt 10 ] && fail "رمز باید حداقل ۱۰ کاراکتر باشد"

read -rp "۴) کد مرچنت زرین‌پال (اگر ندارید Enter بزنید و بعداً در .env بگذارید): " ZARINPAL_ID

# ---------- ۳) تولید رمزهای امن تصادفی ----------
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_ACCESS_SECRET=$(openssl rand -hex 32)
JWT_REFRESH_SECRET=$(openssl rand -hex 32)
say "رمزهای امن داخلی به‌صورت تصادفی ساخته شدند"

# ---------- ۴) ساخت فایل .env ----------
cat > .env << EOF
# ---- دیتابیس (داخلی — نیازی به تغییر نیست) ----
POSTGRES_USER=golsaas
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
POSTGRES_DB=golsaas
DATABASE_URL=postgresql://golsaas:${POSTGRES_PASSWORD}@db:5432/golsaas

# ---- امنیت ----
JWT_ACCESS_SECRET=${JWT_ACCESS_SECRET}
JWT_REFRESH_SECRET=${JWT_REFRESH_SECRET}
JWT_ACCESS_TTL=900
JWT_REFRESH_TTL=2592000
NODE_ENV=production
PORT=3000

# ---- مدیرکل ----
SUPERADMIN_EMAIL=${ADMIN_EMAIL}
SUPERADMIN_PASSWORD=${ADMIN_PASSWORD}

# ---- سیاست‌ها ----
TRIAL_DAYS=7
MAX_LOGIN_ATTEMPTS=5
LOCKOUT_MINUTES=10
PASSWORD_MIN_LENGTH=8

# ---- پیامک (پیش‌فرض: چاپ در لاگ؛ برای اتصال واقعی کاوه‌نگار را تنظیم کنید) ----
SMS_PROVIDER=console
SMS_OTP_TTL_SECONDS=120
SMS_OTP_LENGTH=6

# ---- زرین‌پال ----
ZARINPAL_MERCHANT_ID=${ZARINPAL_ID:-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx}
ZARINPAL_SANDBOX=false
ZARINPAL_CALLBACK_URL=https://api.${DOMAIN}/api/v1/payments/zarinpal/verify

# ---- آدرس‌ها ----
PUBLIC_API_URL=https://api.${DOMAIN}/api/v1
CORS_ORIGINS=https://${DOMAIN}
EOF
say "فایل تنظیمات (.env) ساخته شد"

# ---------- ۵) آماده‌سازی Nginx با دامنهٔ واقعی ----------
sed -i "s/__DOMAIN__/${DOMAIN}/g" nginx/nginx.conf
say "تنظیمات وب‌سرور برای دامنهٔ ${DOMAIN} آماده شد"

# ---------- ۶) گواهی HTTPS ----------
info "دریافت گواهی رایگان HTTPS…"
info "(مطمئن شوید رکورد DNS دامنه و api.${DOMAIN} به IP این سرور اشاره می‌کند)"
mkdir -p certbot/www certbot/conf

# گواهی موقت خودامضا تا nginx بالا بیاید
mkdir -p "certbot/conf/live/${DOMAIN}"
if [ ! -f "certbot/conf/live/${DOMAIN}/fullchain.pem" ]; then
  openssl req -x509 -nodes -newkey rsa:2048 -days 1 \
    -keyout "certbot/conf/live/${DOMAIN}/privkey.pem" \
    -out "certbot/conf/live/${DOMAIN}/fullchain.pem" \
    -subj "/CN=${DOMAIN}" 2>/dev/null
fi

docker compose up -d nginx
docker compose run --rm certbot certbot certonly --webroot \
  -w /var/www/certbot \
  -d "${DOMAIN}" -d "api.${DOMAIN}" \
  --email "${ADMIN_EMAIL}" \
  --agree-tos --no-eff-email --force-renewal || info "گواهی واقعی گرفته نشد؛ بعداً با دستور زیر دوباره تلاش کنید:
     docker compose run --rm certbot certbot certonly --webroot -w /var/www/certbot -d ${DOMAIN} -d api.${DOMAIN} --email ${ADMIN_EMAIL} --agree-tos"
docker compose restart nginx
say "HTTPS فعال شد"

# ---------- ۷) ساخت و اجرای سرویس‌ها ----------
info "ساخت ایمیج‌ها (اولین بار چند دقیقه طول می‌کشد)…"
docker compose build
docker compose up -d db
info "منتظر آماده‌شدن دیتابیس…"
sleep 8

# ---------- ۸) ساخت جداول و داده‌های اولیه ----------
info "اجرای مایگریشن‌های دیتابیس…"
docker compose run --rm --no-deps backend sh -c '
  for f in migrations/0001_types_core.sql migrations/0002_auth_access.sql migrations/0003_billing.sql migrations/0004_business.sql migrations/0005_logs_advanced.sql; do
    apk add --no-cache postgresql-client > /dev/null 2>&1 || true
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
  done
'
say "جداول دیتابیس ساخته شد"

info "پرکردن داده‌های اولیه (پلن‌ها، دسترسی‌ها، مدیرکل)…"
docker compose run --rm --no-deps backend npx ts-node prisma/seed.ts
say "داده‌های اولیه آماده شد"

# ---------- ۹) اجرای نهایی ----------
docker compose up -d
say "همهٔ سرویس‌ها بالا آمدند"

# ---------- ۱۰) نصب بکاپ خودکار ----------
cp scripts/backup.sh /usr/local/bin/golsaas-backup.sh 2>/dev/null || cp backup.sh /usr/local/bin/golsaas-backup.sh
chmod +x /usr/local/bin/golsaas-backup.sh
( crontab -l 2>/dev/null | grep -v golsaas-backup; echo "0 3 * * * /usr/local/bin/golsaas-backup.sh >> /var/log/golsaas-backup.log 2>&1" ) | crontab -
say "بکاپ خودکار شبانه (ساعت ۳ بامداد) فعال شد"

echo ""
echo "============================================================"
say "نصب کامل شد! 🎉"
echo ""
echo "   🌐 سایت شما:        https://${DOMAIN}"
echo "   🛡️  پنل مدیرکل:      https://${DOMAIN}/admin/login"
echo "      ایمیل:            ${ADMIN_EMAIL}"
echo "      رمز:              (همان که وارد کردید)"
echo ""
echo "   📋 دستورهای مفید:"
echo "      مشاهدهٔ لاگ:      docker compose logs -f"
echo "      راه‌اندازی مجدد:   docker compose restart"
echo "      بکاپ دستی:        golsaas-backup.sh"
echo "============================================================"
