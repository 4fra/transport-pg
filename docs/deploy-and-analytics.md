# Deploy and Analytics Runbook (`transport.404fra.pl`)

## 1. GitHub Repository Secrets and Variables

Set under `Settings -> Secrets and variables -> Actions`:

- **Secrets:**
  - `DOKKU_SSH_HOST`: VPS host / IP (e.g. `38.242.250.43`)
  - `DOKKU_SSH_PRIVATE_KEY`: deploy SSH private key authorized for `dokku`
  - `DOKKU_APP_NAME`: `transport-pg`
  - `DOKKU_SSH_HOST_KEY` (optional): pinned `known_hosts` entry
  - `SANITIZER_DENYLIST` (optional): private Zero-Sus denylist
- **Variables (optional, enables cookieless Umami analytics at build time):**
  - `PUBLIC_UMAMI_URL`: `https://analytics.404fra.pl`
  - `PUBLIC_UMAMI_WEBSITE_ID`: website UUID from Umami dashboard

## 2. One-Time Dokku Setup (`transport-pg`)

```bash
dokku apps:create transport-pg
dokku domains:set transport-pg transport.404fra.pl
dokku ports:set transport-pg http:80:3000 https:443:3000
dokku storage:mount transport-pg /var/lib/dokku/data/storage/transport-pg-media:/app/media
dokku letsencrypt:enable transport-pg
```

Upload all **7** local `.opus` files from `media/audio/s1/` to `/var/lib/dokku/data/storage/transport-pg-media/audio/s1/`:

```bash
scp media/audio/s1/*.opus root@<VPS_HOST>:/var/lib/dokku/data/storage/transport-pg-media/audio/s1/
```

Ensure `ghcr.io/4fra/transport-pg` package visibility is **Public** (or run `dokku registry:login ghcr.io` on the VPS).

## 3. Optional Self-Hosted Umami (`analytics.404fra.pl`)

Cookieless analytics with zero GDPR banner overhead and full learning event tracking (`arena_start_daily`, `arena_solve`, `drill_start`, `drill_finish`, `duel_finish`, `podcast_play`, `progress_export`, `progress_import`, `error_report_click`).

```bash
dokku apps:create umami
dokku postgres:create umami-db
dokku postgres:link umami-db umami
dokku git:from-image umami ghcr.io/umami-software/umami:postgresql-latest
dokku config:set umami APP_SECRET="$(openssl rand -hex 32)"
dokku domains:set umami analytics.404fra.pl
dokku ports:set umami http:80:3000 https:443:3000
dokku letsencrypt:enable umami
```

After logging in and creating the `transport.404fra.pl` website inside Umami, set GitHub Actions variables `PUBLIC_UMAMI_URL` and `PUBLIC_UMAMI_WEBSITE_ID` and re-run the `Deploy (Dokku)` workflow.

## 4. Optional Adblock-Proof Log Analytics (GoAccess)

For raw HTTP traffic including visitors running uBlock Origin, `.opus` range hits, and `404` checks:

```bash
ssh root@<VPS_HOST> 'goaccess /var/log/nginx/transport-pg-access.log --log-format=COMBINED -o /tmp/tpg-report.html'
```
