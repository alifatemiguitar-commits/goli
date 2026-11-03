#!/usr/bin/env bash
# بکاپ روزانهٔ دیتابیس — نگه‌داری ۱۴ روز اخیر
set -e
cd "$(dirname "$0")"
[ -f .env ] || cd /root/gol-saas-complete 2>/dev/null || true
source .env 2>/dev/null || true

BACKUP_DIR="./backups"
mkdir -p "$BACKUP_DIR"
FILE="$BACKUP_DIR/golsaas-$(date +%Y%m%d-%H%M).sql.gz"

docker exec golsaas_db pg_dump -U "${POSTGRES_USER:-golsaas}" "${POSTGRES_DB:-golsaas}" | gzip > "$FILE"

# حذف بکاپ‌های قدیمی‌تر از ۱۴ روز
find "$BACKUP_DIR" -name "golsaas-*.sql.gz" -mtime +14 -delete

echo "[$(date)] backup saved: $FILE ($(du -h "$FILE" | cut -f1))"
