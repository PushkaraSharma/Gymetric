#!/bin/bash
# Restore an encrypted dump. A live restore asks before each change and keeps the old database.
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

# Newer AWS CLI releases add checksums that B2 rejects unless they are sent only when required.
export AWS_REQUEST_CHECKSUM_CALCULATION="${AWS_REQUEST_CHECKSUM_CALCULATION:-when_required}"

usage() {
  cat <<'EOF'
Usage:
  gymkarta-restore --list
  gymkarta-restore --latest daily|deploy
  gymkarta-restore --drill --latest daily|deploy
  gymkarta-restore --drill <file>
  gymkarta-restore <file>

--list shows the copies in the backup bucket and does not change anything.
--latest downloads the newest copy of that kind.
--drill loads into <database>_restore. The live database and the API stay as they are.
A live restore asks you to type yes before it stops the API, renames the live database, loads the copy, and starts the API.
EOF
}

confirm() {
  local answer
  printf '%s Type yes to continue: ' "$1"
  read -r answer
  [ "$answer" = "yes" ]
}

db_name() {
  printf '%s' "$DATABASE_URL" | sed -n 's#.*://[^/]*/##; s/[?#].*//; p'
}

db_owner() {
  local owner
  owner="$(printf '%s' "$DATABASE_URL" | sed -n 's#.*://\([^:/]*\).*#\1#p')"
  printf '%s' "${owner:-gymkarta}"
}

require_identifier() {
  printf '%s' "$1" | grep -Eq '^[A-Za-z_][A-Za-z0-9_]*$' || {
    echo "Database name must be letters, numbers, and underscores: $1" >&2
    exit 1
  }
}

download_latest() {
  local kind="$1"
  local prefix="${R2_PREFIX:-prod}"
  local object dest
  : "${R2_BUCKET:?R2_BUCKET is required}"
  : "${R2_ENDPOINT:?R2_ENDPOINT is required}"
  case "$kind" in
    daily | deploy) ;;
    *)
      echo "Kind must be daily or deploy." >&2
      exit 1
      ;;
  esac
  object="$(aws s3 ls "s3://${R2_BUCKET}/${prefix}/${kind}/" --endpoint-url "$R2_ENDPOINT" | awk '{print $4}' | grep -E '^gymkarta-.*\.sql\.gz\.enc$' | sort | tail -n 1 || true)"
  [ -n "$object" ] || {
    echo "No ${kind} backup in s3://${R2_BUCKET}/${prefix}/${kind}/" >&2
    exit 1
  }
  dest="$(mktemp -d)/${object}"
  # The AWS CLI prints "download: ..." on stdout. Send it to stderr so only the path is returned.
  aws s3 cp "s3://${R2_BUCKET}/${prefix}/${kind}/${object}" "$dest" --endpoint-url "$R2_ENDPOINT" >&2
  printf '%s\n' "$dest"
}

list_backups() {
  local prefix="${R2_PREFIX:-prod}"
  local kind
  : "${R2_BUCKET:?R2_BUCKET is required}"
  : "${R2_ENDPOINT:?R2_ENDPOINT is required}"
  for kind in daily deploy; do
    echo "--- ${prefix}/${kind} ---"
    aws s3 ls "s3://${R2_BUCKET}/${prefix}/${kind}/" --endpoint-url "$R2_ENDPOINT" || true
  done
}

load_dump() {
  local file="$1"
  local url="$2"
  openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASSPHRASE -in "$file" | gzip -dc | psql --set ON_ERROR_STOP=1 --dbname="$url"
}

drill=0
latest=""
file=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --list)
      list_backups
      exit 0
      ;;
    --drill)
      drill=1
      shift
      ;;
    --latest)
      latest="${2:-}"
      [ -n "$latest" ] || {
        usage >&2
        exit 1
      }
      shift 2
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      file="$1"
      shift
      ;;
  esac
done

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is required}"

if [ -n "$latest" ]; then
  file="$(download_latest "$latest")"
fi
[ -n "$file" ] && [ -f "$file" ] || {
  usage >&2
  exit 1
}

name="$(db_name)"
owner="$(db_owner)"
require_identifier "$name"
require_identifier "$owner"
echo "Backup file: $file"
echo "Live database: $name"

if [ "$drill" -eq 1 ]; then
  target="${name}_restore"
  confirm "This replaces only ${target}. The live database ${name} is not changed." || {
    echo "Restore cancelled."
    exit 1
  }
  sudo -u postgres psql -d postgres -v ON_ERROR_STOP=1 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${target}' AND pid <> pg_backend_pid();" >/dev/null
  sudo -u postgres psql -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"${target}\";"
  sudo -u postgres createdb -O "$owner" "$target"
  case "$DATABASE_URL" in
    */"$name") drill_url="${DATABASE_URL%/"$name"}/${target}" ;;
    *)
      echo "DATABASE_URL does not end with /${name}." >&2
      exit 1
      ;;
  esac
  load_dump "$file" "$drill_url"
  echo "Drill restore finished in ${target}. The live database was not changed. Drop ${target} when you are finished looking."
  exit 0
fi

bad="${name}_bad_$(date -u +%Y%m%dT%H%M%SZ)"
echo "Live restore plan:"
echo "  1. Stop the API."
echo "  2. Rename ${name} to ${bad}. The current data stays there."
echo "  3. Create an empty ${name} and load this backup into it."
echo "  4. Start the API."

confirm "Stop the API now?" || {
  echo "Restore cancelled. The API was not stopped."
  exit 1
}
systemctl stop gymkarta-api

confirm "Rename ${name} to ${bad}?" || {
  echo "The API is still stopped. Start it again with: systemctl start gymkarta-api"
  exit 1
}
sudo -u postgres psql -d postgres -v ON_ERROR_STOP=1 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${name}' AND pid <> pg_backend_pid();" >/dev/null
sudo -u postgres psql -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE \"${name}\" RENAME TO \"${bad}\";"

confirm "Create an empty ${name} and load the backup into it?" || {
  echo "The API is stopped. The current data is in ${bad}, and ${name} does not exist."
  echo "To put the old database back: sudo -u postgres psql -d postgres -c 'ALTER DATABASE \"${bad}\" RENAME TO \"${name}\";' && systemctl start gymkarta-api"
  exit 1
}
sudo -u postgres createdb -O "$owner" "$name"
if ! load_dump "$file" "$DATABASE_URL"; then
  echo "The load failed. The API is still stopped."
  echo "The backup load is the database named ${name}. The data from before this restore is in ${bad}."
  echo "Do not start the API until you have looked at ${name}."
  exit 1
fi

confirm "Start the API?" || {
  echo "The API is still stopped. The restored database is ${name}. The previous data is in ${bad}."
  echo "Start it when you are ready: systemctl start gymkarta-api"
  exit 0
}
systemctl start gymkarta-api
echo "Restore finished. Sign in and check a member you know."
echo "The previous data is still in ${bad}. Drop that database only after you are sure you do not need it."
