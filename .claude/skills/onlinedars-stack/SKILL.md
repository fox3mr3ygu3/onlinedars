---
name: onlinedars-stack
description: Tech stack, libraries and coding conventions for the OnlineDars learning platform. Use whenever writing, reviewing or scaffolding any code in this repo (frontend, backend, database, course access, PDF certificates, auth, tests, Docker) so every agent uses the same tools and patterns.
---

# OnlineDars — stack & conventions

The spec leaves the stack to the dev team. This is the agreed stack. If you must deviate, record why in `docs/DECISIONS.md`.

## Stack

| Layer                  | Choice                                                                                                                                                                                                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Monorepo               | pnpm workspaces + Turborepo                                                                                                                                                                                                                                                  |
| Language               | TypeScript (strict) everywhere                                                                                                                                                                                                                                               |
| Frontend               | Next.js 15 (App Router, Server Components), React 19                                                                                                                                                                                                                         |
| UI                     | Tailwind CSS v4 + shadcn/ui (Radix) + lucide-react icons                                                                                                                                                                                                                     |
| Forms / validation     | react-hook-form + zod (schemas shared from `packages/shared`)                                                                                                                                                                                                                |
| Data fetching (client) | TanStack Query v5                                                                                                                                                                                                                                                            |
| i18n                   | next-intl without locale routing; locales `uz` (default), `ru`, `en` from the `NEXT_LOCALE` cookie / Accept-Language (`apps/web/src/i18n/config.ts`); messages in `apps/web/messages/{uz,ru,en}.json`                                                                        |
| Backend API            | NestJS 11 (REST, `/api/v1`), OpenAPI via `@nestjs/swagger`                                                                                                                                                                                                                   |
| ORM / DB               | Prisma + PostgreSQL 16                                                                                                                                                                                                                                                       |
| Cache / queues         | Redis + BullMQ (certificate PDF jobs, notifications)                                                                                                                                                                                                                         |
| File storage           | `STORAGE_DRIVER`: local disk (prod default, `uploads` volume) or S3-compatible (MinIO locally) — lesson files, private videos, images, certificate PDFs                                                                                                                      |
| Auth                   | No public sign-up: an ADMIN creates accounts (username / email / phone + password, argon2); no SMS: a forgotten password is reset by an ADMIN (`POST /admin/users/:id/password`); JWT access (15 min) + rotating refresh token in httpOnly cookie; sessions table for revoke |
| PDF                    | Puppeteer rendering an HTML certificate template → stored via `STORAGE_DRIVER`                                                                                                                                                                                               |
| Course access          | Admin grants access or approves a student's access request (no payments, removed 2026-11-24)                                                                                                                                                                                 |
| Logging / monitoring   | pino (nestjs-pino) + daily log files (`LOG_DIR`), Sentry for web + api + worker, `/health` endpoint                                                                                                                                                                          |
| Tests                  | Vitest (unit), Supertest (api e2e), Playwright (web e2e)                                                                                                                                                                                                                     |
| Lint / format          | ESLint + Prettier, Husky + lint-staged                                                                                                                                                                                                                                       |
| Infra                  | Docker Compose (local: postgres, redis, minio; prod: caddy, web, api, worker, postgres, redis); Caddy for HTTPS; nightly `pg_dump` + uploads backup copied off-server                                                                                                        |
| VCS / CI / CD          | GitHub (private repo), GitHub Actions, images in GHCR, SSH deploy to staging (on merge to `main`) and production (on tag `v*`)                                                                                                                                               |
| Monitoring             | Sentry, uptime checks with Telegram alerts, k6 load tests                                                                                                                                                                                                                    |

## Coding rules

**Backend (NestJS)**

- One Nest module per domain, in `apps/api/src/modules/` (e.g. `auth, users, students, courses, modules, lessons, practices, questions, progress, exams, certificates, access-requests, notifications, media, files, reports, settings, audit`).
- Controller → Service → Prisma. No Prisma calls in controllers.
- Every route has guards: `JwtAuthGuard` + `RolesGuard` with `@Roles(...)`. Student routes additionally check ownership (`userId === req.user.id`) or enrollment.
- DTOs validated with zod (`nestjs-zod`) using schemas from `packages/shared`.
- Business invariants live in services and are covered by unit tests:
  - a test (of a lesson or a module, optional) can be switched on only with at least one question; 3 tries, then the lesson(s) must be watched again;
  - a lesson counts as viewed only after 75% of its length (time counted on the server);
  - course publish requires at least one published lesson;
  - exam unlock requires all required lessons and module tests complete;
  - certificate issued once per (user, course) when score ≥ passScore.
- Grading happens only on the server. Endpoints that return questions to students strip `isCorrect`, correct pairs and blank answers.
- Course access: only an ADMIN grants, revokes, approves or rejects (with a reason). Each of these writes an `AuditLog` row (actor, action, entity, before, after, timestamp) and notifies the student.
- Errors: throw Nest HTTP exceptions with a stable `code` string; the web maps codes to i18n messages.

**Frontend (Next.js)**

- Route groups: `(public)`, `(student)` under `/cabinet`, `(admin)` under `/admin`. Middleware redirects by role; the API still enforces it.
- Prefer Server Components for pages; client components only for interactivity (practice player, forms).
- API calls go through the typed client in `apps/web/src/lib/api` (generated from OpenAPI or hand-written with shared zod types).
- No hard-coded user-visible strings — use `useTranslations()` / `getTranslations()`.
- Mobile-first; test at 375px, 768px, 1280px.
- Reuse shadcn components in `apps/web/src/components/ui`; feature components in `src/features/<domain>`.

**Database (Prisma)**

- Core models: `User, Session, Course, Direction, Teacher, Module, Lesson, LessonMaterial, Practice, Question, QuestionOption, Enrollment, LessonProgress, PracticeAttempt, PracticeAnswer, Exam, ExamQuestion, ExamAttempt, Certificate, CertificateTemplate, AccessRequest, Notification, OtpCode, AuditLog, Setting, Faq`.
- Ordering fields: `position Int` on Module/Lesson/Practice/Question.
- Course status enum: `DRAFT, PUBLISHED, HIDDEN, ARCHIVED`; `sequentialUnlock Boolean`. Courses have no price.
- Every schema change = a Prisma migration committed with the code. Seed script creates an admin, a content manager, a student and one complete demo course.

**General**

- Conventional commits (`feat(exams): ...`).
- Secrets only in `.env` (never committed); keep `.env.example` updated.
- Write tests for every business rule listed in `CLAUDE.md`.
