# Oracle Free VM deployment (1 OCPU / 1 GB RAM)

Runs the GymKarta Fastify API, PostgreSQL, and Caddy on a single Oracle Always Free `VM.Standard.A1.Flex` (Arm64, 1 OCPU, 1 GB RAM, Ubuntu LTS) with encrypted Backblaze B2 backups — the same pattern as CoreWave QA.

The Always Free A1 allowance is 2 OCPU / 12 GB in total, so 1 OCPU / 1 GB now and 2 OCPU / 4 GB later both fit inside it.

## 1. Create the VM & firewall

- Tenancy used: the Frankfurt account (home region `eu-frankfurt-1`). Home region can't be changed later, and Frankfurt is further from India than Mumbai, so expect higher latency for users in India. The Frankfurt free A1 allowance was unused, which is why it was chosen.
- Created resources, all in a dedicated `gymkarta` compartment (kept separate from `corewave-prod` and CoreWave's other resources):
  - VCN `gymkarta-vcn` (`10.1.0.0/16`), internet gateway, route table, and public subnet `10.1.0.0/24`
  - Security list `gymkarta-sl`: ingress only on TCP 22, 80, and 443
- Instance: `VM.Standard.A1.Flex` with 1 OCPU and 1 GB memory, Ubuntu 24.04 LTS (Arm64), 50 GB boot volume, SSH key `~/.ssh/gymkarta_oracle_ed25519`.
- If OCI reports "Out of host capacity", retry later or try another availability domain. A1 capacity is often limited in the free tier.
- Assign a **Reserved Public IP** so the IP does not change on reboot.
- In OCI VCN **Security Lists**, allow inbound TCP `22`, `80`, and `443` only. Do **not** open `5432` or `3000`.
- On Ubuntu on OCI, `iptables` blocks 80/443 by default even when OCI Security Lists allow them. Open them on the host:
  ```bash
  sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
  sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
  sudo netfilter-persistent save
  ```

## 2. Add 2 GB swap (required on 1 GB RAM)

Without swap, `npm ci` or `tsc` will OOM on 1 GB RAM:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 3. Install PostgreSQL, Caddy, Node 22, AWS CLI v2

```bash
sudo adduser --disabled-password --gecos "" gymkarta
sudo apt update
sudo apt install -y postgresql postgresql-contrib caddy unzip git build-essential
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# AWS CLI v2 for Backblaze B2 S3-compatible uploads (Arm64 build)
curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-aarch64.zip" -o /tmp/awscliv2.zip
unzip -q /tmp/awscliv2.zip -d /tmp && sudo /tmp/aws/install
```

Create the Postgres user and database:

```bash
sudo -u postgres psql -c "CREATE USER gymkarta WITH PASSWORD 'replace-with-a-long-password';"
sudo -u postgres psql -c "CREATE DATABASE gymkarta OWNER gymkarta;"
```

## 4. Clone repo & configure `.env`

Clone into `/opt/gymkarta` owned by `gymkarta`, then create `/opt/gymkarta/server/.env` (mode `600`) with:
- `PORT=3000`
- `DATABASE_URL=postgres://gymkarta:<password>@127.0.0.1:5432/gymkarta`
- `JWT_SECRET`, `CRON_SECRET`, `CLOUDINARY_*`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `FIREBASE_SERVICE_ACCOUNT_PATH`, `SENTRY_DSN`

## 5. Install backups (Backblaze B2)

Create `/etc/gymkarta-backup.env` (mode `600`):

```bash
DATABASE_URL=postgres://gymkarta:<password>@127.0.0.1:5432/gymkarta
BACKUP_PASSPHRASE=<long-random-secret>
BACKUP_KEEP_DAYS=30
R2_BUCKET=gymkarta-backups
R2_PREFIX=prod
R2_ENDPOINT=https://s3.<region>.backblazeb2.com
AWS_ACCESS_KEY_ID=<B2-key-id>
AWS_SECRET_ACCESS_KEY=<B2-app-key>
AWS_DEFAULT_REGION=<region>
```

Install the scripts and daily cron (`02:15` UTC):

```bash
sudo install -m 700 /opt/gymkarta/server/deploy/backup.sh /usr/local/bin/gymkarta-backup
sudo install -m 700 /opt/gymkarta/server/deploy/restore.sh /usr/local/bin/gymkarta-restore
sudo tee /etc/cron.d/gymkarta-backup >/dev/null <<'EOF'
15 2 * * * root BACKUP_KIND=daily /usr/local/bin/gymkarta-backup
EOF
```

Verify a backup and drill restore:

```bash
sudo BACKUP_KIND=daily /usr/local/bin/gymkarta-backup
sudo /usr/local/bin/gymkarta-restore --list
sudo /usr/local/bin/gymkarta-restore --drill --latest daily
```

## 6. First deploy & GitHub Actions

Point `api.gymkarta.indieroots.in` DNS A record to the VM's Reserved IP, then run:

```bash
sudo /opt/gymkarta/server/deploy/deploy.sh
```

Set GitHub repo secrets for `.github/workflows/deploy-prod.yml`:
- `PROD_HOST`: VM Reserved Public IPv4
- `PROD_USER`: `ubuntu`
- `PROD_SSH_KEY`: Private SSH key whose public half is in `/home/ubuntu/.ssh/authorized_keys`

## 7. Move the data from MongoDB to Postgres

Run this once, before the DNS switch. Do it from your laptop, not on the 1 GB VM, so the migration doesn't compete with the API for memory. The script only reads Mongo.

1. Open a tunnel to the VM's Postgres (it listens only on localhost):
   ```bash
   ssh -L 5433:localhost:5432 ubuntu@<PROD_HOST>
   ```
2. Dry run first. It does all the writes and checks, then rolls back:
   ```bash
   cd server
   MONGO_URI="$MONGO_PROD_URL" DATABASE_URL="postgres://gymkarta:<password>@127.0.0.1:5433/gymkarta" \
     npm run migrate:mongo -- --dry-run
   ```
   Every gym must end with `ok`. A `MISMATCH` line or a non-zero exit means stop and investigate.
3. Rehearse on a throwaway database first if you want to be safe. Create `gymkarta_rehearsal` and point `DATABASE_URL` at it.
4. Do the real run after you tell the gyms the app will be read-only for about an hour. Pause the cron workflows first (`gh workflow disable daily-expiry.yml` and `gh workflow disable daily-push-summary.yml`), then run the same command without `--dry-run`.
5. Compare the old and new APIs, then switch the domain. Full steps are in `server/notes/postgres-cutover.md`.
6. Re-enable the cron workflows and trigger each once.

Take a Mongo backup with `mongodump --uri "$MONGO_PROD_URL" --out <folder>` before step 4.

## Upgrading later (2 OCPU / 4 GB RAM)

When traffic grows, either resize the VM shape in OCI or spin up a 2 OCPU / 4 GB instance, run `gymkarta-restore --latest deploy`, and point `api.gymkarta.indieroots.in` to the new IP. Bump `NODE_OPTIONS=--max-old-space-size=1024` in `gymkarta-api.service`.
