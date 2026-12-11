#!/bin/bash
# Dump PostgreSQL, encrypt it, and upload it to the backup bucket through its S3-compatible API (Backblaze B2). Does not stop the database.
# BACKUP_KIND=daily and deploy each keep BACKUP_KEEP_DAYS days (default 30).
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo $0" >&2
  exit 1
fi

if [ -f /etc/gymkarta-backup.env ]; then
  set -a
  # shellcheck disable=SC1091
  . /etc/gymkarta-backup.env
  set +a
fi

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is required}"
: "${R2_BUCKET:?R2_BUCKET is required}"
: "${R2_ENDPOINT:?R2_ENDPOINT is required}"

# Newer AWS CLI releases add checksums that B2 rejects unless they are sent only when required.
export AWS_REQUEST_CHECKSUM_CALCULATION="${AWS_REQUEST_CHECKSUM_CALCULATION:-when_required}"

prefix="${R2_PREFIX:-prod}"
kind="${BACKUP_KIND:-daily}"
keep_days="${BACKUP_KEEP_DAYS:-30}"
case "$keep_days" in
  '' | *[!0-9]*)
    echo "BACKUP_KEEP_DAYS must be a whole number of days." >&2
    exit 1
    ;;
esac
case "$kind" in
  daily | deploy) ;;
  *)
    echo "BACKUP_KIND must be daily or deploy." >&2
    exit 1
    ;;
esac

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
name="gymkarta-${stamp}.sql.gz.enc"
if [ -n "${BACKUP_LABEL:-}" ]; then
  label="$(printf '%s' "$BACKUP_LABEL" | tr -cd 'A-Za-z0-9._-')"
  [ -n "$label" ] || {
    echo "BACKUP_LABEL has no usable characters." >&2
    exit 1
  }
  name="gymkarta-${stamp}-${label}.sql.gz.enc"
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

pg_dump --no-owner --dbname="$DATABASE_URL" | gzip | openssl enc -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASSPHRASE -out "$work/$name"
aws s3 cp "$work/$name" "s3://${R2_BUCKET}/${prefix}/${kind}/${name}" --endpoint-url "$R2_ENDPOINT"
echo "Uploaded s3://${R2_BUCKET}/${prefix}/${kind}/${name}"

if date -u -d "${keep_days} days ago" +%Y%m%dT%H%M%SZ >/dev/null 2>&1; then
  cutoff="$(date -u -d "${keep_days} days ago" +%Y%m%dT%H%M%SZ)"
else
  cutoff="$(date -u -v-"${keep_days}"d +%Y%m%dT%H%M%SZ)"
fi

aws s3 ls "s3://${R2_BUCKET}/${prefix}/${kind}/" --endpoint-url "$R2_ENDPOINT" | awk '{print $4}' | while read -r object; do
  [ -n "$object" ] || continue
  object_stamp="$(printf '%s' "$object" | sed -n 's/^gymkarta-\([0-9]\{8\}T[0-9]\{6\}Z\).*/\1/p')"
  if [ -n "$object_stamp" ] && [[ "$object_stamp" < "$cutoff" ]]; then
    aws s3 rm "s3://${R2_BUCKET}/${prefix}/${kind}/${object}" --endpoint-url "$R2_ENDPOINT"
    echo "Removed old backup ${object}"
  fi
done
