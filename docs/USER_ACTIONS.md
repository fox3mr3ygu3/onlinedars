# Waiting on you (the user)

Agents add items here when something needs a human decision, a credential, or an admin action.
They keep working on everything else and mock or stub what's blocked. Tick an item when it's done.

## Merges waiting for you

- [ ] **Merge PR #1** (Phase 0 foundation + CI/CD) into `main`: https://github.com/fox3mr3ygu3/onlinedars/pull/1. CI is fully green (run 45069204297). Use "Create a merge commit" (not squash) so the Phase 1 branches merge cleanly. The overnight agent was not permitted to merge into `main`.

## Credentials & accounts (agents use mocks/test stubs until these exist)

- [ ] **Sentry** (free plan is enough): create one project (platform "Next.js" or "Node"), copy its DSN into the server `.env` as `SENTRY_DSN=…`, set `SENTRY_ENVIRONMENT=staging` or `production`, then redeploy. Web (server + browser), api and worker all report to it. Log files on the server work without it (`docs/DEPLOYMENT.md` → "Logs").
- [ ] SMTP/email provider (optional, for email notifications)
- [ ] Optional: enable Windows **Developer Mode** (Settings → System → For developers) if you want `next build` to produce the standalone output locally; not needed for normal dev.

## Decisions

- [x] 2026-11-24: courses are opened only by admin permission (access requests); online payments removed. Payme/Click accounts are no longer needed.

- [ ] Confirm the stack in `.claude/skills/onlinedars-stack/SKILL.md` with the client
- [ ] Hosting provider for staging + production (check Uzbek personal-data residency law with legal counsel)
- [ ] Domain name (e.g. onlinedars.uz) and DNS access

## Going live (added 2026-12-10)

- [ ] A Linux server (Ubuntu LTS, 4+ vCPU, 8+ GB RAM, SSD; in Uzbekistan if the data-residency rule applies) and a domain pointed at it. One DNS name is enough now (no files subdomain).
- [ ] After the first deploy, create the first admin once: `docker compose -f docker-compose.prod.yml run --rm -e ADMIN_USERNAME=… -e ADMIN_PASSWORD=… -e ADMIN_FULLNAME=… api node dist/cli/create-admin.js`. The same command resets a forgotten admin password.
- [ ] Server `.env` from `infra/docker/prod.env.example`: set SITE_DOMAIN, ACME_EMAIL, WEB_URL, FILES_PUBLIC_URL, strong passwords and JWT secrets.
- [ ] Cron the two nightly backups (lines at the top of `scripts/pg_dump.sh` and `scripts/files_backup.sh` on the server) and set `BACKUP_REMOTE` for an off-server copy.

## Admin actions on your PCs / GitHub

- [ ] Install **Docker Desktop** on each PC (`winget install --id Docker.DockerDesktop -e`, needs admin + restart). Until then, DB-backed tests run only in GitHub Actions CI.
- [x] GitHub → repo Settings → Branches: protect `main` (require PR + green CI). Done 2026-11-23 on the user's request (see `docs/DECISIONS.md`).
- [ ] Review the PRs agents opened overnight (see `docs/HANDOFF.md`)

## CI/CD setup (added by devops, 2026-11-22) — details in `docs/DEPLOYMENT.md` → "Turning on deploys"

- [x] Branch protection on `main` (done 2026-11-23, also requires `Playwright full-stack (acceptance)`; applies to admins): require a PR, require status checks `Lint + typecheck`, `Unit tests`, `API e2e + migrations`, `Build`, `Playwright smoke`, `Docker image (web)`, `Docker image (api)`, `Docker image (worker)`; block force pushes. (Optional: require code-owner review — CODEOWNERS is `@fox3mr3ygu3`.)
- [ ] Repo → Settings → Environments: create **`staging`** and **`production`**. On `production`: add yourself as required reviewer, limit deployments to tags `v*`.
- [ ] When a staging server exists: run `infra/scripts/server-setup.sh` on it, then add environment secrets `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`, `ENV_FILE` (template `infra/docker/prod.env.example`), and repo **variables** `STAGING_HOST`, `STAGING_URL`. Same later for production (`PRODUCTION_HOST`, `PRODUCTION_URL`). Until then deploy jobs are skipped, not failed.
- [ ] Optional: Telegram bot for deploy notifications → secrets `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` in both environments.
- [ ] GHCR packages (`onlinedars-web`, `onlinedars-api`, `onlinedars-worker`) appear after the first merge to `main`. Keep them **private**; in each package's settings confirm the `onlinedars` repo has access (Actions). Nothing to do for the servers: deploys log in with the run's own token.
- [ ] Repo → Settings → Variables: add **`IMAGE_HOSTS`** = the public site origins of staging and production, comma-separated (e.g. `https://staging.example.uz,https://example.uz`). Uploaded images are served from `<site>/api/v1/files/…`; this lets Next resize covers and avatars to WebP. Without it they still show, just at full size.
- [ ] Decide the MinIO plan for production (community images are no longer published; see `docs/DECISIONS.md`). Uploads, lesson videos **and certificate PDFs** all use `STORAGE_DRIVER`. With `local` in production, the `api` and `worker` containers must share the same `UPLOAD_DIR` volume. With S3, keep `videos/*` and `certificates/*` private (anonymous read only on `uploads/*`).

## Dependency advisories (pnpm audit, prod deps, 2026-11-23) — owner: architect (root `package.json` / versions)

- [x] Fixed with `pnpm.overrides` in the root `package.json` (2026-11-23): `postcss`, `effect`, `deepmerge-ts` (8, Prisma CLI verified), `basic-ftp`. Remaining 3 highs (`extract-zip`, `zod` 3 via chromium-bidi) sit in puppeteer's browser-download code, which we never run; see `docs/DECISIONS.md`. Nothing to do unless a fix appears.

## Certificates (added by backend-learning, 2026-11-23)

- [ ] **After the release with the clean certificate background**: sign in as an admin, open Admin → Certificates and press "Berilgan sertifikatlarni yangilash" once, so certificates issued earlier are made again without the signature and stamp. If a template uses its own uploaded background, upload a clean one first.

- [ ] **Confirm the certificate with the academy** (design is their sample, 2026-12-10): (1) the sample's "№ 00002" running number: done 2026-12-21, an optional template field that starts from № 00001. (2) The number is printed as `OD-XXXX-XXXX-XXXX` (unguessable, used in the QR/verify link), not `SM-000002`. Is that OK? (3) "… N soatga" uses the course's total lesson time; set lesson durations so it matches the official hours. (4) Since 2026-12-17 the certificate has no director's name, signature or stamp (removed from the image); send a new image if the design changes.

- [ ] For local certificate PDFs: set `PUPPETEER_EXECUTABLE_PATH` in `.env` to your Chrome (e.g. `C:\Program Files\Google\Chrome\Application\chrome.exe`). Without it, certificates are still issued and verifiable; only the PDF download answers "being prepared". The worker Docker image already has Chromium.
- [ ] Confirm with the client: exam retakes are blocked after a pass, and a timed-out exam is graded from the answers autosaved before the deadline.

## File storage (added by backend-content, 2026-11-23)

- [ ] Decide whether paid lesson files may be public-by-unguessable-URL (current v1 design) or must be private with short-lived signed links (more work, safer). If public is fine: set a MinIO/S3 bucket policy allowing anonymous `GetObject` on `uploads/*` only.
- [ ] Without MinIO on a PC, put `STORAGE_DRIVER=local` in your `.env` so uploads go to `apps/api/.uploads/`.
