# Deploy Huddle on one VM

This guide puts the whole campus on a single Linux server: the web app, the world server, calls, sign-in email and HTTPS. It fits a school of a few hundred people. The example domain is `example.edu`; use your own everywhere you see it.

## What runs where

| Piece | Runs as | Listens on | Public address |
| --- | --- | --- | --- |
| Web app (Next.js) | systemd `huddle-web` | 127.0.0.1:3100 | `https://campus.example.edu` |
| World server (presence, chat, music) | systemd `huddle-world` | :3101 (firewalled) | `https://world.campus.example.edu` |
| Calls (LiveKit, with TURN) | Docker, host network | 7880 local, 7881/tcp, 50000–60000/udp, 3478/udp, 5349/tcp | `wss://livekit.campus.example.edu` |
| MongoDB (accounts, sessions, music) | Docker | 127.0.0.1:27017 | none |
| Redis | Docker | 127.0.0.1:6379 | none |
| Caddy (HTTPS, renews certificates) | systemd `caddy` | 80, 443 | all of the above |

The files this guide refers to live in [`deploy/`](../deploy).

## 1. The server

- Ubuntu 24.04 LTS, 2 vCPU, 4 GB RAM, 40 GB disk is enough to start. Calls are the heaviest part: plan about 1 vCPU per 50 people on calls at once.
- A public IPv4 address. LiveKit needs to see it, so avoid NAT setups that hide it.

Point these DNS **A records** at the server's address:

```
campus.example.edu
world.campus.example.edu
livekit.campus.example.edu
turn.campus.example.edu
```

Open the firewall, and nothing else:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80,443/tcp
sudo ufw allow 7881/tcp
sudo ufw allow 5349/tcp
sudo ufw allow 3478/udp
sudo ufw allow 50000:60000/udp
sudo ufw enable
```

Ports 3100, 3101, 7880, 27017 and 6379 stay closed; Caddy reaches them locally.

## 2. Install the tools

```bash
sudo apt update && sudo apt install -y git ca-certificates curl debian-keyring debian-archive-keyring apt-transport-https
# Docker
curl -fsSL https://get.docker.com | sudo sh
# Node 22 and pnpm
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs
sudo corepack enable
# Caddy
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

Create a user for the app and fetch the code:

```bash
sudo useradd --system --create-home --home-dir /opt/huddle --shell /usr/sbin/nologin huddle
sudo -u huddle git clone https://github.com/HarshitKumar9030/huddle.git /opt/huddle
```

## 3. Settings and secrets

```bash
sudo mkdir -p /etc/huddle
sudo cp /opt/huddle/deploy/huddle.env.example /etc/huddle/huddle.env
sudo cp /opt/huddle/deploy/livekit.yaml /etc/huddle/livekit.yaml
sudo chown root:huddle /etc/huddle/huddle.env && sudo chmod 640 /etc/huddle/huddle.env
sudo chmod 600 /etc/huddle/livekit.yaml
```

Make the secrets on the server, never on a laptop you share:

```bash
openssl rand -base64 48   # WORLD_TICKET_SECRET
openssl rand -base64 32   # the LiveKit API secret
```

Edit `/etc/huddle/huddle.env`:

- **`HUDDLE_OWNER_EMAILS`**: your own email address. Owners can open the ops panel and change everyone's role. Put real addresses only in this file, never in the repository.
- **`HUDDLE_ALLOWED_DOMAINS`**: email domains whose people may join on their own as students, such as your school's domain. Leave it empty to make the campus invitation-only.
- **`HUDDLE_PUBLIC_URL`**, **`NEXT_PUBLIC_WORLD_URL`**, **`WORLD_ALLOWED_ORIGIN`**, **`LIVEKIT_PUBLIC_URL`**: your four addresses from step 1. The public URL must start with `https://`, or sign-in stays switched off.
- **`LIVEKIT_API_KEY`** / **`LIVEKIT_API_SECRET`**: the same pair you write under `keys:` in `/etc/huddle/livekit.yaml`.

Edit `/etc/huddle/livekit.yaml`: set the key and secret, and replace `example.edu` with your domain.

### Email

Sign-in links and invitations are sent with Cloudflare Email Sending. In Cloudflare:

1. Add your sending domain (for example `mail.example.edu`) under **Email Sending** and add the DNS records it asks for.
2. Create an API token with the **Email Sending: Edit** permission.
3. Put the account ID and token in `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_EMAIL_API_TOKEN`, and set `MAIL_SENDER_DOMAIN` to the sending domain. `MAIL_FROM` must be an address on that domain.

Production refuses any other mail setup, so a missing setting shows as an error instead of silently dropping mail.

## 4. Start the services

```bash
cd /opt/huddle
sudo docker compose -f deploy/compose.yml up -d --wait mongo redis
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo sed -i 's/example\.edu/YOUR-DOMAIN/g' /etc/caddy/Caddyfile   # use your domain
sudo systemctl reload caddy
```

Wait a minute for Caddy to get certificates (`sudo journalctl -u caddy -f` shows progress), then start LiveKit, which uses the TURN certificate Caddy just fetched:

```bash
sudo docker compose -f deploy/compose.yml up -d livekit
```

## 5. Build and run the app

`NEXT_PUBLIC_*` values are built into the web app, so build with the settings loaded:

```bash
cd /opt/huddle
sudo -u huddle bash -c 'pnpm install --frozen-lockfile && set -a && . /etc/huddle/huddle.env && set +a && pnpm --filter @huddle/web build'
sudo -u huddle bash -c 'set -a && . /etc/huddle/huddle.env && set +a && pnpm db:migrate'
sudo cp deploy/huddle-web.service deploy/huddle-world.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now huddle-web huddle-world
```

Run `pnpm install` without `NODE_ENV=production` in your shell: the world server runs through `tsx`, which is a development dependency.

## 6. First sign-in

1. Open `https://campus.example.edu` and choose **Enter campus**.
2. Enter your owner email. A sign-in link arrives within a minute; it works once and expires in 15 minutes.
3. The link opens a page with a **Sign in** button. It asks for that click so email security scanners that open links can't use it up.
4. In the campus, open your profile menu and choose **Ops panel**. From there you can see who has joined and when they last visited, sign-in numbers for the last two weeks, invite people, change roles and suspend accounts.

Roles: owners and admins can change roles and use the ops panel; staff can invite people and run rooms (they are moderators on campus); students and guests are members. Nobody can change their own role or manage someone at their own level, and the last owner can't be removed.

## 7. Keep it running

**Updates**

```bash
cd /opt/huddle
sudo -u huddle git pull
sudo -u huddle bash -c 'pnpm install --frozen-lockfile && set -a && . /etc/huddle/huddle.env && set +a && pnpm --filter @huddle/web build && pnpm db:migrate'
sudo systemctl restart huddle-web huddle-world
```

**Backups.** Everything that matters is in MongoDB. A nightly dump, kept for 14 days:

```bash
sudo mkdir -p /var/backups/huddle
echo '15 3 * * * root docker compose -f /opt/huddle/deploy/compose.yml exec -T mongo mongodump --archive --gzip > /var/backups/huddle/huddle-$(date +\%F).gz && find /var/backups/huddle -name "*.gz" -mtime +14 -delete' | sudo tee /etc/cron.d/huddle-backup
```

Copy `/var/backups/huddle` off the server as well; a backup on the same disk doesn't survive losing the disk. Restore with `mongorestore --archive --gzip < file`.

**TURN certificate.** Caddy renews certificates on its own, but LiveKit reads its certificate only at start. Restart it monthly:

```bash
echo '0 4 1 * * root docker compose -f /opt/huddle/deploy/compose.yml restart livekit' | sudo tee /etc/cron.d/huddle-livekit
```

**Logs**

```bash
sudo journalctl -u huddle-web -f
sudo journalctl -u huddle-world -f
sudo docker compose -f /opt/huddle/deploy/compose.yml logs -f livekit
```

## Security notes

- Secrets live only in `/etc/huddle`, readable by root and the `huddle` group. Nothing secret is built into the browser bundle; call credentials are short-lived tokens the server issues per person.
- The development guest identity can't run in production: the web app refuses it and the world server rejects development tickets.
- Sessions are `__Host-` cookies: HTTPS only, not readable by scripts, scoped to your domain. Sign-in links and session tokens are stored only as hashes.
- Sign-in requests are rate limited per address and per email. The limiter lives in the web process, which is right for one VM; add a shared store before running more than one web process.
- Suspending someone in the ops panel signs them out everywhere at once. Someone already on the campus stays connected until their next page load, at most a few minutes.

## Troubleshooting

| Symptom | Look at |
| --- | --- |
| "Sign-in isn’t set up on this server yet" | `MONGODB_URI` or `HUDDLE_PUBLIC_URL` is missing, or the public URL isn't `https://`. |
| "We couldn’t send the email just now" | `journalctl -u huddle-web` shows the mail error code: usually the Cloudflare token or an unverified sending domain. |
| Someone gets no email | Their address isn't an owner, on an allowed domain or invited. The page says the same either way on purpose. Invite them from the ops panel. |
| The campus loads but nobody else appears | The world address or `WORLD_ALLOWED_ORIGIN` doesn't match; check the browser console and `journalctl -u huddle-world`. |
| Calls connect but there's no sound or video | UDP 50000–60000 or 3478 is blocked by the provider's firewall as well as `ufw`; check both. |
