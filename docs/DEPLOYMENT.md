# Deployment, operations & scaling

## Environments

| Env        | URL (example)              | Deployed when              | Data             |
| ---------- | -------------------------- | -------------------------- | ---------------- |
| local      | `localhost:3000` / `:4000` | `pnpm dev`                 | seed data        |
| staging    | `staging.onlinedars.uz`    | every merge to `main`      | seed + test data |
| production | `onlinedars.uz`            | tag `v*` + manual approval | real             |

Staging and production are separate servers (or at least separate databases, storage buckets and secrets).

## Hosting

- **Data residency:** Uzbek law is understood to require personal data of Uzbek citizens to be stored on servers in Uzbekistan. **Confirm this with legal counsel**, then pick a local cloud or data-center provider for production.
- Start with **one Linux VPS** (Ubuntu LTS, 4–8 vCPU, 8–16 GB RAM, SSD) per environment.
- Run everything with **Docker Compose**: `caddy` (HTTPS reverse proxy, automatic Let's Encrypt), `web`, `api`, `worker` (BullMQ jobs), `postgres`, `redis`. Uploaded files, lesson videos and certificate PDFs are stored on the server disk in the `uploads` volume shared by `api` and `worker` (`STORAGE_DRIVER=local`); MinIO was dropped because its images are no longer published. A provider's S3 can replace the volume later (`STORAGE_DRIVER=s3`, see `infra/docker/prod.env.example`).
- DNS: `onlinedars.uz` → the server. Caddy serves web and API on the **same origin** (`/api/*` → api container); files are served by the api under `/api/v1/files/…` (`FILES_PUBLIC_URL`), private videos and certificate PDFs only after an access check. One DNS name is enough. Same-origin keeps auth cookies first-party and lets one web image serve staging and production (`NEXT_PUBLIC_API_URL=/api/v1`).

## CI (GitHub Actions — `.github/workflows/ci.yml`)

Runs on every push and PR (a newer push cancels the older run). Jobs run in parallel:

| Job                  | What                                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint + typecheck     | `pnpm install --frozen-lockfile` (pnpm store cached), `db:generate`, `lint`, `typecheck`                                                                                  |
| Unit tests           | `pnpm test` (Vitest, no DB)                                                                                                                                               |
| API e2e + migrations | Postgres 16 + Redis 7 service containers; `db:migrate:deploy` on a fresh DB, `prisma migrate diff --exit-code` (schema has no un-migrated changes), `db:seed`, `test:e2e` |
| Build                | `pnpm build`                                                                                                                                                              |
| Playwright smoke     | only when `e2e/playwright.config.*` exists; runs tests tagged `@smoke` (full suite nightly, later)                                                                        |
| Docker images build  | builds web/api/worker images without pushing (not on `main`, where deploy builds them)                                                                                    |
| Dependency audit     | `pnpm audit --prod --audit-level=high`, reported but not blocking                                                                                                         |

Shared setup lives in `.github/actions/setup` (pnpm version comes from `packageManager` in the root `package.json`).

Branch protection on `main`: require CI green and 1 review (self-review is fine when solo), and no direct pushes.

## CD (`.github/workflows/deploy.yml`)

```
merge to main ─► build Docker images (web, api, worker)
              ─► push to GHCR (ghcr.io/<owner>/onlinedars-{web,api,worker}:<full sha> and :main)
              ─► SSH to staging ─► docker compose pull ─► prisma migrate deploy ─► up -d ─► health check

push tag v* ──► images built from the tagged commit, tagged :<sha>, :v1.2.0, :v1.2
              ─► GitHub Environment "production" (manual approval)
              ─► SSH to production ─► backup DB ─► migrate ─► up -d ─► health check ─► notify
```

- The workflow uploads `infra/docker-compose.prod.yml`, `infra/caddy/Caddyfile` and `infra/scripts/{deploy,rollback,backup-db}.sh` to `/opt/onlinedars`, writes `/opt/onlinedars/.env` from the `ENV_FILE` secret, logs in to GHCR with the run's own token, and runs `scripts/deploy.sh <tag>` (`.github/actions/ssh-deploy`).
- **Health check:** api `GET /api/v1/health` and web `/` must be healthy within 90 s (container healthchecks), then the public URL is checked through Caddy. If not healthy, `deploy.sh` starts the previous tag again and the job fails.
- **Rollback:** Actions → Deploy → _Run workflow_ → environment + `image_tag` (e.g. `v1.1.0` or a commit sha). On the server: `./scripts/rollback.sh [tag]`. Rollbacks never run migrations. Migrations must be **backward-compatible** (expand → migrate data → contract in a later release), so old code still runs on the new schema.
- **Worker** image = api image + Chromium (Puppeteer certificate PDFs) + LibreOffice (PDF previews of Office files) + ffmpeg (smaller copies of lesson videos); runs `node dist/worker.js`. Videos are converted one at a time, lowest quality first; a long video keeps the CPU busy for a while and its copies take extra disk space (`renditions/` in the uploads volume).

### Turning on deploys (once a server exists)

Deploy jobs are **skipped** until the repo variable for that environment exists, so CI stays green before there are servers.

1. Prepare the server: `infra/scripts/server-setup.sh` (see its header). Point DNS for `SITE_DOMAIN` and `FILES_DOMAIN` at it.
2. Repo → Settings → Secrets and variables → Actions → **Variables** (repository level, not secret):
   `STAGING_HOST`, `STAGING_URL` (e.g. `https://staging.onlinedars.uz`), later `PRODUCTION_HOST`, `PRODUCTION_URL`.
   Optional `STAGING_DOMAIN` / `PRODUCTION_DOMAIN`: a hostname that overrides `SITE_DOMAIN`, `WEB_URL` and
   `FILES_PUBLIC_URL` from `ENV_FILE` on deploy, so the address can change without editing the secret
   (e.g. `185-196-219-82.sslip.io` while a new domain waits for the registry). Keep `*_URL` in step with it.
3. Repo → Settings → Environments → `staging` and `production`, each with **secrets**:
   | Secret                                   | Value                                                                           |
   | ---------------------------------------- | ------------------------------------------------------------------------------- |
   | `SSH_PRIVATE_KEY`                        | private key of the server's `deploy` user (ed25519, made for this purpose only) |
   | `SSH_KNOWN_HOSTS`                        | output of `ssh-keyscan -t ed25519 <host>`                                       |
   | `ENV_FILE`                               | the whole server `.env` (template: `infra/docker/prod.env.example`)             |
   | `SSH_USER`, `SSH_PORT`                   | optional, default `deploy` / `22`                                               |
   | `GHCR_USER`, `GHCR_TOKEN`                | optional; default is the run's `GITHUB_TOKEN`                                   |
   | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | optional deploy notifications                                                   |
4. `production` environment: add yourself as **required reviewer** and restrict deployment to tags `v*`.

## Backups

- Nightly `scripts/pg_dump.sh` (database) and `scripts/files_backup.sh` (uploads volume), copied **off-server** with rclone when `BACKUP_REMOTE` is set (a second provider or location). Cron lines are at the top of each script. Keep 7 daily, 4 weekly and 6 monthly copies. The video copies in `renditions/` are left out: they are made again from the original when a video is opened. Restore: `infra/scripts/RESTORE.md`.
- Back up before every production deploy.
- **Practise a restore monthly** on staging, and write down how long it takes.

## Monitoring & alerts

- **Sentry** (web server + browser, api, worker): errors with release tags. Off until `SENTRY_DSN` is set in the server `.env`. One Sentry project is enough: each event has a `service` tag (`web`, `web-browser`, `api`, `worker`) and `SENTRY_ENVIRONMENT` (`staging` / `production`) tells the servers apart. The DSN is read at runtime, so the same image works everywhere (browser stack traces stay minified: no source-map upload yet).
- **Uptime monitor** (e.g. UptimeRobot or Better Stack) on `/` and `/health`. Alerts go to Telegram.
- **Server metrics:** CPU, RAM, disk, DB connections (Netdata, or Grafana + Prometheus later).
- **Logs:** see "Logs" below. Centralize (Loki) once there is more than one server.
- **Business alerts:** access requests waiting over 1 working day, certificate job failures, 5xx rate above 1%.

## Logs

Every app writes JSON lines (one event per line) to **files on the server that survive restarts and deploys**, in `/opt/onlinedars/logs/` (bind-mounted into the containers as `/app/logs`; `deploy.sh` creates the folders):

| Folder    | Files                      | What is in them                                                              |
| --------- | -------------------------- | ---------------------------------------------------------------------------- |
| `api/`    | `app.<date>.<n>.log`       | every request and app message at `LOG_LEVEL` (4xx as `warn`, 5xx as `error`) |
| `api/`    | `error.<date>.<n>.log`     | errors only: 5xx and failed jobs, with stack traces                          |
| `worker/` | `app.*.log`, `error.*.log` | the same for background jobs (certificate PDFs)                              |
| `web/`    | `error.<date>.log`         | Next.js server errors: page, route, stack and the `digest` code              |

- **Rotation:** a new file each day (UTC) and whenever a file passes 100 MB; about 30 files of each kind are kept, older ones are deleted automatically.
- **Secrets are never logged:** auth headers, cookies, passwords and OTP codes are replaced with `[redacted]`.
- **Error code on the page:** when a page crashes the student sees "Error code: …". That code is the `digest` in `web/error.*.log`, so a support message can be matched to the logged error.
- Container stdout is also kept by Docker (`docker compose logs api`, 5 × 10 MB per container), but it is **deleted on every deploy**. Use the files for anything older than the last deploy.

Reading them on the server (`cd /opt/onlinedars/logs`):

```bash
tail -f api/app.*.log                                   # live
ls -lt api/ | head                                      # newest files
cat api/error.*.log | jq -r '[(.time/1000|floor|todate), .req.method, .req.url, .msg] | @tsv'   # errors, short
grep -h '"digest":"1234567"' web/error.*.log | jq .     # one error by the code a student sent
grep -h '"statusCode":500' api/app.*.log | jq -c '{time, url: .req.url, ms: .responseTime}'
```

Copying them to your PC (PowerShell): `scp -r deploy@<server>:/opt/onlinedars/logs .\server-logs`. Then open the files in any editor, or use `jq`. `jq` on the server: `sudo apt install jq`.

## Security checklist

- SSH key login only, firewall (ports 22, 80, 443 only), fail2ban, automatic OS security updates.
- DB and Redis are **not** exposed publicly (Docker internal network only).
- Rate limiting on auth, OTP and exam submit; CORS limited to our domains; secure cookies.
- Dependabot + `pnpm audit` in CI; review and update dependencies monthly.

## Scaling stages (move to the next only when monitoring shows the need)

| Stage | Setup                                                                         | Rough capacity*                    |
| ----- | ----------------------------------------------------------------------------- | ---------------------------------- |
| 1     | Single server, Docker Compose                                                 | first few thousand active students |
| 2     | + CDN for static files, images and video; object storage off-server           | big drop in server bandwidth       |
| 3     | PostgreSQL on its own server / managed DB, connection pooling (PgBouncer)     | —                                  |
| 4     | 2+ app servers behind a load balancer; Redis shared; worker scaled separately | tens of thousands                  |
| 5     | DB read replica for reports, caching hot catalog data in Redis                | —                                  |

\*Estimates only. **Load-test with k6 before launch** (e.g. 1,000 students submitting an exam at the same minute) and set the real numbers here.

The app is designed to scale out: stateless API (JWT + Redis), files in S3, heavy work (PDF, SMS) in BullMQ queues.

## Maintenance routine

| When              | Task                                                                       |
| ----------------- | -------------------------------------------------------------------------- |
| Daily (automatic) | backups, error alerts, uptime                                              |
| Weekly            | review Sentry, Dependabot PRs, old pending access requests                 |
| Monthly           | restore test, dependency updates, disk and DB size check, security patches |

Disk: after a healthy deploy, the app images of older releases are deleted in the background (`logs/cleanup.log`); only the running one and the one before it (for rollback) stay. Before the download this happens only when less than `MIN_FREE_GB` (8) is free. The deploy log shows the free disk space. Backups (`backups/`), uploads and videos still grow: check them with `df -h` and `du -sh /opt/onlinedars/backups`.
| Each release | changelog (`CHANGELOG.md`), tag, staging check, prod deploy, smoke test |
| Yearly | rotate secrets and merchant keys, review hosting size and cost |
