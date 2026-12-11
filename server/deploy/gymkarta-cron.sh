#!/bin/sh
# Runs one GymKarta daily job against the local API.
# Usage: gymkarta-cron expiry | reminders | push-summary
#
# Runs once per cron trigger and never retries: every job sends WhatsApp or push
# messages, so a retry could send duplicates. If a run fails, the log shows it
# and the next scheduled run picks up the state.
set -eu

job="${1:-}"
case "$job" in
  expiry) path=/api/system/run-expiry-check ;;
  reminders) path=/api/system/run-reminders ;;
  push-summary) path=/api/system/run-push-summary ;;
  *)
    echo "usage: $0 expiry | reminders | push-summary" >&2
    exit 2
    ;;
esac

ENV_FILE="${ENV_FILE:-/opt/gymkarta/server/.env}"
secret="$(sed -n 's/^CRON_SECRET=//p' "$ENV_FILE" | head -n 1 | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//")"
if [ -z "$secret" ]; then
  echo "CRON_SECRET is missing from $ENV_FILE" >&2
  exit 1
fi

ts() { date -u +%Y-%m-%dT%H:%M:%SZ; }

echo "[$(ts)] $job start"
# The secret is only in the request body, never in the log line.
set +e
response="$(curl -sS --fail --max-time 1800 \
  --request POST \
  --url "http://127.0.0.1:3000$path" \
  --header 'Content-Type: application/json' \
  --data "{\"secret\":\"$secret\"}" 2>&1)"
rc=$?
set -e

echo "[$(ts)] $job exit=$rc response=$response"
exit "$rc"
