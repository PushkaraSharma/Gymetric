#!/bin/sh
set -eu

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo $0" >&2
  exit 1
fi

exec 9>/var/lock/gymkarta-deploy.lock
flock -n 9 || {
  echo "A deploy is already running." >&2
  exit 1
}

REPO=/opt/gymkarta
SERVER="$REPO/server"
BRANCH="${DEPLOY_BRANCH:-main}"
HEALTH_URL="${HEALTH_URL:-https://api.gymkarta.indieroots.in/health}"

set -a
# shellcheck disable=SC1091
. "$SERVER/.env"
set +a
: "${DATABASE_URL:?DATABASE_URL is missing from $SERVER/.env}"

as_app() {
  runuser -u gymkarta -- env HOME=/home/gymkarta NODE_OPTIONS=--max-old-space-size=900 "$@"
}

cd "$REPO"
if [ ! -x /usr/local/bin/gymkarta-backup ] || [ ! -f /etc/gymkarta-backup.env ]; then
  echo "Refusing to deploy: install gymkarta-backup and /etc/gymkarta-backup.env first." >&2
  exit 1
fi

label="$(as_app git rev-parse --short HEAD)"
BACKUP_KIND=deploy BACKUP_LABEL="$label" /usr/local/bin/gymkarta-backup

as_app git fetch origin
as_app git checkout "$BRANCH"
as_app git reset --hard "origin/$BRANCH"
as_app bash -lc "cd $SERVER && npm ci && npm run gcp-build"

cp "$SERVER/deploy/gymkarta-api.service" /etc/systemd/system/gymkarta-api.service
cp "${CADDY_SOURCE:-$SERVER/deploy/Caddyfile}" /etc/caddy/Caddyfile
install -m 0755 -o root -g root "$SERVER/deploy/gymkarta-cron.sh" /usr/local/bin/gymkarta-cron
install -m 0644 -o root -g root "$SERVER/deploy/gymkarta-jobs.cron" /etc/cron.d/gymkarta-jobs
systemctl daemon-reload
if systemctl is-active --quiet caddy; then
  systemctl reload caddy
fi
systemctl restart gymkarta-api

i=0
while [ "$i" -lt 15 ]; do
  if curl -fsS "$HEALTH_URL" >/dev/null; then
    echo "Deployed $BRANCH. Health check passed."
    exit 0
  fi
  i=$((i + 1))
  sleep 2
done

echo "API did not become healthy at $HEALTH_URL" >&2
systemctl status gymkarta-api --no-pager >&2 || true
journalctl -u gymkarta-api -n 40 --no-pager >&2 || true
exit 1
