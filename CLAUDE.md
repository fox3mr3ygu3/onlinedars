# OnlineDars — project context (auto-loaded every prompt)

OnlineDars is an online learning platform (modelled on mohirdev.uz UX). An admin creates the student's account,
the student asks for a course (an admin grants access), studies lessons, completes interactive practices, passes a final exam and
receives a verifiable PDF certificate. Full spec (Uzbek): `docs/SPEC_uz.txt`.

## Repo location (read first)

- The working copy lives at **`C:\dev\onlinedars`** on every PC, cloned from `https://github.com/fox3mr3ygu3/onlinedars`. GitHub is the only sync and backup for code.
- **Never work inside a OneDrive, Dropbox or Google Drive folder.** If the current directory path contains `OneDrive` (e.g. the old `C:\Users\…\OneDrive\Desktop\platform`), stop and tell the user to open `C:\dev\onlinedars` instead. Don't edit files there.
- On a new PC without the repo, run `git clone https://github.com/fox3mr3ygu3/onlinedars.git C:\dev\onlinedars` and follow "Setting up a new PC" in `docs/GIT_WORKFLOW.md`.
- The user keeps OneDrive for personal files. Don't suggest turning it off.

## Three parts

- **Public Panel** — landing, course catalog (search/filter), directions, course page (with "request access"), teachers, FAQ, auth.
- **Student Panel** — dashboard, my courses, lessons, interactive practice, exam, results, certificates (PDF), access requests, profile.
- **Admin Panel** — dashboard, courses, modules, lessons, practices, questions, exams, certificate templates, access requests, students, reports, settings, audit log.

## Hard business rules (never break these)

1. Hierarchy: Course → Module → Lesson → Practice → Question.
2. **Tests are optional** (decided 2026-12-13). A test can be put after a lesson, at the end of a module, both or neither. **The admin decides its size** (any number of practices and questions; no 4×6 rule any more): it can be switched on (`testEnabled`) once it has a question, and losing its last question switches it off (DB trigger + service). **"Auto-create test" for module tests** (decided 2026-12-17, replaces the per-student draw): in a module-test practice the admin types N and the server picks N questions at random, once, from the module's published lessons' tests and links them in (`PracticeQuestionLink`, never copies; an edit in the lesson shows there too). They are the same for every student and every try (only the order is shuffled), listed with the practice's questions, and can be taken out again (the question stays in its lesson). Linked questions of published lessons count as the test's questions. Practices without questions are hidden from students. A lesson can be published without a test. A course can be published with at least one published lesson; drafts stay hidden from students, and lessons may be added to a published course.
3. Question types (v1): `MULTIPLE_CHOICE` (single or multi), `TRUE_FALSE`, `MATCHING`, `FILL_BLANK`, `IMAGE_BASED`.
4. Lesson complete = material viewed + required practices of its test done (no test: viewing is enough). **A lesson counts as viewed only after 75% of its length** (`requiredWatchSeconds`: 30 min → 23 min; no length → no minimum), counted on the server while the page is open, faster when an uploaded video plays faster (up to 2×, `MAX_PLAYBACK_SPEED`, decided 2026-12-14); its test opens after that. **A required practice with a pass score has 3 tries** (`MAX_TEST_TRIES`); when they run out, the lesson (module test: all required lessons of the module) must be watched again, which gives 3 new tries. Passed practices and completed lessons stay so. Sequential unlocking of next lesson/module is a per-course admin setting; a module's test opens after the module's required lessons and must be finished before the next module. Content added later never re-locks what a student has already viewed, completed or started.
5. Final exam unlocks only after all required lessons and module tests are complete. Question count, time limit, pass score are admin-configured. Grading is server-side and automatic. **Its pool is its own questions, plus (if the admin ticks it, decided 2026-12-17) the lesson-test questions of the course's published lessons, used where they are and never copied.** "Pick at random" (`randomPick`) and "shuffle the order" (`shuffleQuestions`) are separate settings.
6. Passing the exam auto-issues a PDF certificate: full name, course name, issue date, unique certificate ID, public verify URL `/verify/{certificateId}`.
7. Roles: `ADMIN`, `CONTENT_MANAGER`, `STUDENT`. **There is no public sign-up** (decided 2026-12-10): only an ADMIN creates accounts (`POST /admin/students`, only login and first password are required; the student fills in their own name and phone on first sign-in, and can't start an exam without a name); nobody else can sign in. An ADMIN can reset any other user's password (`POST /admin/users/:id/password`, audited). **Authorization is always checked on the server**; hiding UI is not enough. A student can only read their own data.
8. Course access (decided 2026-11-24; replaces payments): **courses are never sold or self-enrolled.** Access is granted **only by an ADMIN**, either directly (student page → grant) or by approving a student's access request (`PENDING` → `APPROVED` | `REJECTED`, a rejection needs a reason the student sees). This applies to every course; courses have no price. Staff cannot request or enrol. A course is `PUBLIC` (default: listed for everyone, its program is visible, anyone signed in may ask for access) or `PRIVATE` (decided 2026-12-13: only students an admin granted it to can see it; it is in no list, its page is 404 and it cannot be requested). Every grant, revoke, approval and rejection is written to the audit log and notifies the student. There is no Payme/Click, checkout, order or payment code.
9. Correct answers are never sent to the client before submission. After a failed try with tries left, the result says only which questions were wrong; correct answers and explanations come once the practice is passed or the tries run out (decided 2026-12-13).

## Out of scope (v1)

Native mobile apps, live video/webinars, HR/ERP/warehouse/payroll, complex gamification, forum, chat, online payments (removed 2026-11-24).

## Conventions

- UI languages (decided 2026-12-10): **Uzbek (Latin, default), Russian, English.** All UI strings go through i18n — add every new key to `apps/web/messages/uz.json`, `ru.json` and `en.json` (a unit test fails if keys or `{placeholders}` differ). No hard-coded text. Course content (titles, lessons, questions) is not translated. A client component that uses a new top-level namespace needs it in `apps/web/src/i18n/client-namespaces.ts` (a spec checks this).
- Code, identifiers, commits, comments: English.
- Mobile-first responsive; minimal, clean design. Visual rules (colours, shapes, account bar, **no people or animals in the UI**): `docs/DESIGN.md`.
- Stack, libraries and coding rules: see the `onlinedars-stack` skill (`.claude/skills/onlinedars-stack/SKILL.md`). Follow it; don't add new major dependencies without noting it in `docs/DECISIONS.md`.
- Folder layout: `docs/STRUCTURE.md` (imported below). Put files where it says.
- Work split / ownership per agent: `docs/TASKS.md`. Before starting work, find your agent's section and stay inside its owned paths.

## Session routine (do this every session, on any PC)

**At the start, before any edits:**

1. `git status`. If there are uncommitted changes you didn't make, stop and ask the user what they are.
2. `git fetch` then `git pull` on the current branch. If it's a feature branch, also check whether `main` moved (`git log HEAD..origin/main --oneline`) and offer to rebase.
3. Read the latest entries in `docs/HANDOFF.md` to see where the last session stopped.
4. Open your agent's section in `docs/TASKS.md` and pick the next unchecked item.
5. If you'll work on a new task, create a branch (`feat/…`, `fix/…`, `chore/…`) from up-to-date `main`. Never work on `main` directly.
6. If `package.json`, the lockfile or `prisma/` changed in the pull, run `pnpm install` and `pnpm db:migrate`.

**At the end, or when the user says they're stopping or switching PCs:**

1. Run lint + typecheck + tests for what you touched.
2. Commit with a Conventional Commit message. Unfinished work is fine as `wip: …` on the feature branch.
3. `git push`. Nothing may be left only on this PC.
4. Tick finished items in `docs/TASKS.md`.
5. Add an entry at the top of `docs/HANDOFF.md`: date, agent, branch, what was done, what's next, blockers.
6. Tell the user the branch name and whether a PR is ready to open.

The user has approved this end-of-session commit + push to feature branches ("I'm done", "switching PCs" = run it). Pushing to `main`, merging PRs, or tagging releases still needs an explicit yes.

## Working rules (set by the user, 2026-11-22)

- **Push after every finished feature**, not only at session end, so another PC or agent can continue any time.
- **Every new function gets tests** (unit tests for services/utils, API e2e for endpoints, Playwright for key UI flows). A feature isn't done until its tests pass locally or in CI.
- Use as many parallel agents as the ownership split allows. Each parallel agent works in its own git worktree and branch.
- Anything that needs a human (credentials, hosting, admin installs, repo settings, business decisions) goes into `docs/USER_ACTIONS.md`. Don't block on it: mock or stub it and continue.
- Autonomous mode: when the user has said to carry on without confirmation, agents may open PRs and merge them into `main` **after CI is green**. Never force-push `main`, never tag releases, and never touch production systems.

## Local environment notes

- Package manager: pnpm 9 (`npm i -g pnpm@9` if missing).
- GitHub CLI on Windows: `"/c/Program Files/GitHub CLI/gh.exe"` from Git Bash if `gh` isn't on PATH.
- If Docker isn't installed on the current PC, run unit tests, typecheck and build locally. DB/Redis-backed e2e tests then run in GitHub Actions; push and check with `gh run watch`.

## Git & delivery

- GitHub is the source of truth; the user works from several PCs. Pull at the start of a session and push before ending.
- Never commit directly to `main`. Use a branch (`feat/…`, `fix/…`, `chore/…`), Conventional Commits, and a PR that needs green CI. Details: `docs/GIT_WORKFLOW.md`.
- `main` auto-deploys to staging; a `v*` tag deploys to production after approval. Environments, CI/CD, backups, monitoring and scaling: `docs/DEPLOYMENT.md`.
- Never commit secrets or `.env`. Add new env vars to `.env.example`.
- Prisma migrations must be backward-compatible (expand → migrate → contract) so a rollback is safe.

@docs/STRUCTURE.md
