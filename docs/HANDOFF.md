# Handoff log

Newest entry first. Each session adds one entry before ending, so work can continue on any PC.

<!--
## YYYY-MM-DD — <agent> — <branch>
- Done: …
- Next: …
- Blockers / questions: …
-->

## 2026-12-22 — coordinator — feat/mobile-ui + release v1.14.0

- Done: PR #44 brought up to date with main and finished. Phone menus use `LanguageRow` and
  `AccountRows` (plain rows, nothing pops up); cabinet and admin show the languages in the drawer
  below 640 px. `acceptance/mobile-panels.spec.ts` checks every page at 320, 360, 393, 430 and
  740 px for sideways scroll, cut-off elements and header overlaps, with touch styles on.
  The changelog for v1.14.0 (#80 course delete/archive, #44) rides on this branch.
- Deploy: migration `0018_certificate_outlives_course` runs by itself after the backup. After a
  course with certificates was deleted, roll forward, not back.
- Not tested in Safari or on a real phone, only Chromium phone emulation.
- Next: merge when green, tag `v1.14.0`, the user approves `production`.
- Blockers / questions: none.

## 2026-12-22 — coordinator — feat/course-delete-or-archive

- Done: "Delete course" now offers archive or delete. An ADMIN can delete a course that has students
  or certificates (tick to confirm, `?withStudents=true`, audited `COURSE_DELETED`); issued
  certificates stay valid, downloadable and can be rendered again (migration
  `0018_certificate_outlives_course`). API e2e `course-delete.e2e-spec.ts`.
- Next: merge when green, then the phone layout (PR #44) and release v1.14.0.
- Blockers / questions: none.

## 2026-12-21 — coordinator — release v1.13.0

- Done: changelog for v1.13.0 (#78 certificate templates: own text gets a new draggable box,
  optional serial number № 00001).
- Deploy: migration `0017_certificate_serial_number` runs by itself after the backup and numbers
  the certificates already issued by issue date.
- After the production deploy: to print the number, switch "Tartib raqami" on in the template,
  then "Berilgan sertifikatlarni yangilash" for certificates already issued.
- Next: merge, tag `v1.13.0`, the user approves `production`.
- Blockers / questions: were № 00001–00011 already given out on paper? The platform counts from 1.

## 2026-12-21 — coordinator — feat/certificate-text-box-serial

- Done: in the certificate template editor "add your own text" creates a new box on a free place
  (`newBox` in `field-box.ts`), focused for typing and draggable. New optional field `serialNumber`
  (№ 00001): `Certificate.serialNumber`, counted by a Postgres sequence over all certificates
  (migration 0017, older certificates numbered by issue date).
- Next: PR, merge when green, release.
- Blockers / questions: none. The user confirmed: the count starts from 1, printed as № 00001
  like on their paper template.

## 2026-12-18 — coordinator — release v1.12.0

- Done: changelog for v1.12.0 (#75 "auto-create test" for module tests: N random lesson-test
  questions linked once, the same for every student; replaces the per-student draw).
- Deploy: migration `0016_module_test_linked_questions` runs by itself after the backup.
- Still open on production (from v1.11.0): GDP final exam has 0 own questions; tick
  "Dars testlari savollarini ham qo'shish" on its exam page and save.
- Next: merge, tag `v1.12.0`, the user approves `production`.
- Blockers / questions: none.

## 2026-12-17 — coordinator — feat/module-test-auto-create

- Done: replaced the per-student random draw of module tests with "auto-create test": the admin
  picks N, the server links N random lesson-test questions once (`PracticeQuestionLink`, migration
  0016), the same for every student, shown in the practice's question list with their lesson and
  removable. Old `randomQuestionCount` values are converted to links by the migration; the column
  stays (contract later). API + web + unit specs; e2e `module-test-auto-create.e2e-spec.ts` runs
  in CI.
- Next: PR, merge when green; release with the v1.11.0 deploy (still waiting for the user's
  production approval when this was written).
- Blockers / questions: none.

## 2026-12-17 — coordinator — release v1.11.0

- Done: changelog for v1.11.0 (#73 final exam uses lesson-test questions, random pick and shuffle
  split; #74 module-test row reads as its own test). The release commit rides on #74's branch to
  save a CI round; the user asked for merge and release.
- Deploy: migration `0015_exam_lesson_questions_random_pick` runs by itself after the backup.
- After the production deploy: GDP final exam is active with 0 own questions; tick
  "Dars testlari savollarini ham qo'shish" on its exam page and save.
- Next: merge #74 after green CI, tag `v1.11.0`, the user approves `production`.
- Blockers / questions: none.

## 2026-12-17 — coordinator — fix/module-test-row-button

- Done: the module-test row on the course program page had an icon-only edit link and a bare
  "Test" switch; the user read it as "students must pass the lesson tests". Now: "Test yaratish" /
  "Testni tahrirlash" button, "Talabalar uchun yoqilgan" switch, and a hint that it is a separate
  test after the module's lessons. Lesson rows keep their compact controls.
- Next: merge, then release v1.11.0 (with #73).
- Blockers / questions: none.

## 2026-12-17 — coordinator — feat/exam-lesson-questions

- Done: final exam can also draw from the course's lesson-test questions (tick, default off; used
  where they are, never copied: no duplicates in the DB). "Pick at random" and "shuffle the order"
  are two settings now (migration `0015_exam_lesson_questions_random_pick`, `randomPick` starts
  equal to `shuffleQuestions`). Fixed: editing an exam question (web sent PATCH, API has PUT) and
  the question list stopping at 100. API e2e `exam-lesson-questions.e2e-spec.ts` (CI only here).
- Live data: the GDP course's final exam is active with 0 own questions; after the release the
  admin ticks "Dars testlari savollarini ham qo'shish" there (60 questions).
- Next: merge after green CI, release (the user decides).
- Blockers / questions: none.

## 2026-12-17 — coordinator — chore/release-v1.10.0

- Done: changelog for v1.10.0 (module test random questions #69, certificate without signature and
  stamp + regenerate button #70; both merged). The user asked for the release.
- Deploy: migration `0014_module_test_random_pool` (new column with default 0, CHECK, replaced
  `enforce_test_complete`) runs by itself after the backup. No new env.
- After the production deploy: an admin presses "Berilgan sertifikatlarni yangilash" on Admin →
  Certificates once, so issued certificates are made again without the signature and stamp.
- Next: merge after green CI, tag `v1.10.0` (needs the user's yes), the user approves `production`.
- Blockers / questions: none.

## 2026-12-17 — coordinator — fix/certificate-no-sign-stamp

- Done: removed the director's signature and stamp from certificates. They were drawn into the
  background image, so `apps/api/src/templates/certificate/assets/sino-background.jpg` (and its web
  copy `apps/web/public/brand/sino-certificate-bg.jpg`) now has the whole signature row painted out
  with the white background (x 240–1230, y 720–975 of 1491×1055: "Direktor", line, signature,
  stamp, "M.Z.NURULLAYEVA"); frame, logo and "SERTIFIKAT" untouched, same size, same JPEG tables.
  The HTML template never had signature fields; comments updated, a spec guards it. The seed's
  default template stores no background, so it uses the new image automatically. Checked a PDF
  rendered locally with the real renderer (Chrome) and the built-in template.
- Issued certificates: the user asked to regenerate them. Added `POST /admin/certificates/regenerate-pdfs`
  (ADMIN, audited `CERTIFICATE_PDFS_REGENERATED`) and the button "Berilgan sertifikatlarni
  yangilash" on Admin → Certificates. It queues a forced re-render (`force` job, own job id) of every
  certificate that is not revoked; number, name, course title and date are snapshots and stay, the
  current template/background/course hours are used, and the old PDF stays downloadable until the
  new one replaces it (same key). Nothing ran against production.
- Admin templates with their own uploaded background (`CertificateTemplate.backgroundImageUrl`)
  keep that image; an admin must upload a clean one, then press the button again.
- Next: merge after green CI, release; **after the production deploy an admin presses the button
  once** (also in USER_ACTIONS).

## 2026-12-17 — coordinator — feat/module-test-random-pool

- Done: a module test can draw random questions from the module's lesson tests. Per practice:
  `randomQuestionCount` (0 = off), with or without own questions. Pool = questions of the module's
  published lessons whose test is on. The draw is not stored: seeded with
  `modpool:{practiceId}:{userId}:{tries}`, recomputed in `submitPractice` inside the advisory lock,
  so the graded set is the served set; a new try draws again. "Has questions" (student filter,
  counters, switch-off, DB trigger) counts the draw. Admin: number field with "N ta mavjud" in the
  module practice editor and the "new practice" dialog; the practice card shows "+N tasodifiy".
  Migration `0014_module_test_random_pool` (column + CHECK + replaced `enforce_test_complete`).
- Tests: API unit (draw helper, progress, practices, content utils, lessons) and web unit pass
  locally. The new API e2e `module-test-pool.e2e-spec.ts` was not run here (no Docker/Postgres on
  this PC); CI runs it.
- Next: merge after green CI (the user decides). Release notes: migration 0014 runs by itself.
- Blockers / questions: none.

## 2026-12-16 — coordinator — chore/release-v1.9.0

- Done: changelog for v1.9.0 (per-student test shuffle #67, background image cleanup on deploy #66).
  The user asked for the release.
- Deploy: no migrations, no new env. First release that uses the background cleanup after a healthy deploy.
- Next: merge after green CI, tag `v1.9.0`, the user approves `production`.
- Blockers / questions: none.

## 2026-12-16 — coordinator — feat/test-shuffle

- Done: lesson and module tests are shuffled per student: question order and the options of
  MULTIPLE_CHOICE / IMAGE_BASED questions (true/false keeps True, False). The order is seeded with
  HMAC(JWT_ACCESS_SECRET, practice + student + number of tries), so it is stable on reload, differs
  between students and changes on every new try, and the stored order can't be worked out from it.
  The final exam, when `shuffleQuestions` is on, now also shuffles options (per attempt). The result
  screen lists questions in the order the student saw them. Grading is by id, so nothing else changed.
- Next: merge after green CI. A per-test on/off toggle could be added later if the admin wants one.
- Blockers / questions: none.

## 2026-12-15 — coordinator — fix/deploy-cleanup-background

- Done: the v1.8.1 production deploy timed out twice (30 min) while deleting old images: on this
  server one `docker image rm` takes 1-12 minutes. Cleanup now runs after a healthy deploy, detached
  (`deploy.sh --cleanup`, log in `logs/cleanup.log`), and before the pull only below `MIN_FREE_GB`.
  Production job limit 30 → 60 minutes. Tested locally with fake `docker`/`df`.
- The server now holds only v1.7.0 and v1.8.1 images (28 GB free), so the v1.8.1 re-run had no
  cleanup to do.
- Next: merge after green CI; it applies from the next release tag.
- Blockers / questions: none.

## 2026-12-15 — coordinator — fix/deploy-disk-cleanup

- Done: the `v1.8.0` production deploy failed while pulling images: "no space left on device". Nothing
  had changed on the server (it stops before backup and migration); the site stayed on v1.7.0.
  `deploy.sh` now removes this app's web/api/worker images of every tag except the running one and the
  new one before pulling (and after a healthy start), and logs free disk. Tested locally with a fake
  `docker` (normal, fresh server, failing `docker image ls`, look-alike tags). Release as v1.8.1.
- Next: tag `v1.8.1`, the user approves `production`; check the deploy log for the free-disk lines.
  If the pull still fails, the disk is full of something else (backups, uploads, video copies): look
  with `df -h` / `docker system df` on the server.
- Blockers / questions: none.

## 2026-12-15 — coordinator — chore/release-v1.8.0

- Done: changelog for v1.8.0 (support reports #61, translated notifications and the unsaved-exam
  notice #62, SMS password reset removed #63; all merged). The user asked for the release.
- Deploy: migration `0013_support_tickets` (new tables and enums only) runs by itself after the
  backup. No new env. `ESKIZ_*` in the server `.env` is ignored now and can be deleted.
- Next: tag `v1.8.0` on `main`; the user approves the `production` deployment. After it: send a test
  report as a student and answer it as admin; GPN content (final exam, pass scores, lesson lengths,
  placeholder questions); support contacts in Settings.
- Blockers / questions: none.

## 2026-12-15 — coordinator — fix/remove-sms-password-reset

- Done: merged #62 and #61 (user's yes). Removed SMS password reset as the user asked: the three
  `/auth` OTP/reset endpoints, OTP service, Eskiz/console SMS providers, `ESKIZ_*` env, the
  forgot-password form, its translations and docs. `/forgot-password` redirects to
  `/password-help`; the profile hint no longer promises SMS.
- Kept: `OtpCode` table and `OtpPurpose` enum (rollback-safe); the no-op notification SMS channel.
- Tests: all unit tests, typecheck, lint. API e2e now checks the three endpoints are 404.
- Deploy: no migration. `ESKIZ_*` can be deleted from the server `.env` (ignored now).
- Next: release; later migration to drop `OtpCode` / `OtpPurpose`; support-reply notifications
  are still Uzbek-only.
- Blockers / questions: none.

## 2026-12-15 — coordinator (side session) — feat/support-reports

- Done (asked by the user): "Report a problem" support tickets. Students: top-bar button and footer
  link → `/cabinet/support/new` (bug with steps / expected / actual + up to 3 screenshots, content,
  access, password, other; page, browser, screen and course / lesson attached), "Murojaatlarim" list
  and detail with replies. Signed out: `/password-help` from the sign-in and forgot-password pages.
  Admin: `/admin/support` inbox with the new-count badge, detail with screenshots and technical
  details, reply, status / priority / assignee, "Yangi parol berish" for password requests. Why and
  how: `docs/DECISIONS.md` (2026-12-15); routes: `docs/api/ROUTES.md`; admin guide section 13.
- Tests: API unit (`support.service.spec.ts`), API e2e (`test/support.e2e-spec.ts`: ownership, roles,
  audit, notifications, signed-out limits), web unit, Playwright `e2e/acceptance/support-ticket.spec.ts`.
  DB e2e and Playwright full-stack ran only in CI (no Docker on this PC).
- Deploy: migration `0013_support_tickets` (new enums + tables only). No new env, no new dependency.
- Next: the user reviews and merges the PR; release when they say so.
- Blockers / questions: none.

## 2026-12-14 — coordinator — chore/release-v1.7.0

- Done: changelog for v1.7.0 (certificate templates from a PDF with a form, PR #59 is merged). The user
  asked for the release.
- Deploy: no migration, no new env. There is no staging server (`STAGING_HOST` is not set), so this
  version was not tried on a server before.
- Next: the user approves the `production` deployment of tag `v1.7.0`. After it: make a template from a
  real PDF of the academy with no course ticked and "Standart shablon" off, look at it, then tick the
  courses.
- Blockers / questions: content managers see "Sertifikat shablonlari" in the menu, but the API allows
  only ADMIN.

## 2026-12-14 — coordinator — feat/certificate-form-fields

- Done (asked by the user): certificate templates from a PDF with a form. The PDF's texts are found and
  clickable, each field is connected by a click, the sample text leaves the design, own texts, boxes
  that fit long text, suggestions in uz/ru/en, saving blocked while a required field has no place.
  Why and how: `docs/DECISIONS.md` (2026-12-14); for admins: `docs/ADMIN_GUIDE_uz.md`, section 11.
- Tests: unit, API e2e (also: two certificates of one template have their own number and QR code),
  Playwright `e2e/acceptance/certificate-template.spec.ts`. Looked at PDFs from the worker image:
  landscape, portrait, a 120-character name, a very long course name, Uzbek Cyrillic.
- Deploy: no migration, no new env. Nine `@fontsource` packages in web and api.
- Next: the user merges and releases when they say so. Try a real certificate PDF of the academy: only
  self-made samples were used so far.
- Questions: content managers see "Sertifikat shablonlari" in the menu, but the API allows only ADMIN.
  Hide the menu item, or allow them?

## 2026-12-14 — coordinator — chore/release-v1.6.0

- Done: changelog for v1.6.0 (video quality and speed, certificate templates from a PDF, speed counts
  towards the watch time; PR #57 is merged). The user asked for the release.
- Deploy: migration `0012_video_qualities_certificate_layout` runs by itself after the backup. No new env.
  The worker image now has ffmpeg. Check the free disk space of the server first: video copies need room.
- Next: the user approves the `production` deployment of tag `v1.6.0`. After it: open each older video
  once so its copies are made, and check the countdown of a lesson at 2×.
- Blockers / questions: none.

## 2026-12-14 — coordinator — feat/video-quality-certificate-pdf

- Done (asked by the user): quality (360p–1080p) and speed (0.5×–2×) menus for uploaded lesson videos;
  certificate templates from a PDF with the fields placed by dragging, number and QR put on by the
  platform; courses ticked on the template page. Saving an edited template works again (the web app
  sent PATCH, the API has PUT).
- Tests: unit, API e2e, Playwright smoke. Checked by hand with the real worker image: a 1080p video
  became 360/480/720p, the player at 1280 and 375 px, a landscape and a portrait certificate PDF.
- Deploy: migration `0012_video_qualities_certificate_layout` (one nullable column, one table). No new
  env on the server: ffmpeg is in the worker image, which grows by a few hundred MB. Video copies need
  extra disk and worker CPU.
- Next: merge the PR and release, when the user says so. Then open the live videos once, so their
  copies are made.
- Decided by the user: playback speed counts towards the 75 % watch time (up to 2×).
- Local Redis: db 5 belongs to the `academy` worktree. Check `INFO keyspace` before taking a number.

## 2026-12-15 — coordinator — fix/notification-texts-exam-notice

- Done: live-site test of sino-mededu.uz as admin and student (all pages, 355 admin API reads,
  authorization, watch time, practice tries, exam, certificate PDF and verify). Fixed the two code
  bugs found: notifications are built from `type` + `data` in the UI language
  (`features/cabinet/notification-text.ts`; old certificate rows with the bare `certificateIssued`
  key read well too), and the admin exam page shows a notice while no exam is saved.
- Tests: `notification-text.spec.tsx`, `exam-editor.spec.tsx`, `certificates.spec.ts`. All web and
  API unit tests, typecheck and lint pass. (Locally, run `pnpm --filter @onlinedars/shared build`
  and `prisma generate` after a pull, or several specs fail with stale builds.)
- Deploy: no migration, no new env.
- Next (admin content, not code): GPN has no final exam (save it on its exam page and add
  questions); 31 of 44 GPN practices have pass score 0; GPN lessons have no length; GPN practice
  questions are placeholders ("1"–"6"); lesson titles are file names; direction "gdp" has
  placeholder text; teachers, FAQ and support contacts are empty. Eskiz SMS is still not set up,
  but the profile page promises SMS password reset.
- Blockers / questions: none. PR #61 (support reports) touches `NotificationsList.tsx` and the
  message files too; expect a small merge conflict.

## 2026-12-13 — coordinator — chore/release-v1.5.1

- Done: changelog for v1.5.1 (admin exam page fix, PR #55). The user asked for the release.
- Deploy: web change only. No migration, no new env.
- Next: the user approves the `production` deployment of tag `v1.5.1`. After it: check the exam
  settings of live courses (GPN), and re-record the exam part of the admin video.
- Blockers / questions: none.

## 2026-12-13 — frontend-admin — fix/admin-exam-config

- Done: the exam page read the API's `{ courseId, exam, … }` reply as the exam itself. A new exam
  showed "no exam for this course" after saving, and a reload showed the default settings instead of
  the saved ones (saving again overwrote them). `getExam`/`saveExam` now return `exam`.
- Tests: `exam-editor.spec.tsx` (fails on the old code), an acceptance test in `admin.spec.ts`.
- Deploy: web only. No migration, no new env.
- Next: PR, then a patch release. Check the exam settings of live courses once: they may have been
  overwritten with the defaults (20 questions, 30 minutes, 70%, unlimited tries).
- Blockers / questions: none.

## 2026-12-13 — coordinator — chore/release-v1.5.0

- Done: changelog for v1.5.0 (optional and module tests, free test size, 3 tries with a rewatch,
  minimum watch time, answers hidden until done; PRs #51–#53). The user asked for the release.
- Deploy: migrations up to `0011_test_tries_watch_time` run by themselves after the backup. No new env.
  There is no staging server: merging to `main` only builds the images.
- Next: tag `v1.5.0` on `main`; the user approves the `production` deployment. After it: set pass
  scores on older tests and lengths on lessons.
- Blockers / questions: none.

## 2026-12-13 — coordinator — feat/hide-answers-until-done

- Done: after a failed try with tries left, the API sends no correct answers or explanations
  (`answersHidden`); they appear on a pass or after the last try. PR #52 is merged.
- Tests: unit, API e2e, all Playwright specs; result screen checked at 375 px.
- Deploy: no migration, no new env.
- Next: set pass scores on older tests and lengths on lessons (admin), then a release PR.
- Blockers / questions: none.

## 2026-12-13 — coordinator — feat/test-tries-watch-time

- Done: (1) tests have any size, the 4×6 rule is gone; (2) 3 tries per required practice, then the
  lesson (module test: the module's required lessons) must be watched again for 3 new ones;
  (3) a lesson counts as viewed after 75% of its length, counted on the server; its test opens then.
- Tests: unit, API e2e and all Playwright specs; a 1-minute lesson checked in real time; screens
  checked at 375 and 1280 px.
- Deploy: migration `0011_test_tries_watch_time` (additive). No new env. Run `pnpm db:migrate`.
- Next: tests made before this have pass score 0, so the 3 tries start only after an admin sets a
  pass score.
- Blockers / questions: none.

## 2026-12-13 — coordinator — feat/optional-tests

- Done: (1) tests are optional and can sit after a lesson and/or at the end of a module
  (`testEnabled`, `/admin/modules/:id/test`, `/cabinet/courses/:id/modules/:id/test`); (2) a course
  is publishable while some lessons are drafts; (3) lessons and whole modules are published with a
  checkbox in the program editor; (4) lessons can be added to a published course without re-locking
  anything a student already opened.
- Tests: unit, API e2e and all Playwright specs (new `acceptance/optional-tests.spec.ts`); checked
  in a browser at 375 and 1280 px.
- Deploy: migration `0010_optional_tests` (backfills `testEnabled`; tried on a copy of a dev
  database). No new env. Run `pnpm db:migrate` locally. Rollback limits: `docs/DECISIONS.md`.
- Next: merge, then a release PR and tag when the user wants it live.
- Blockers / questions: none.

## 2026-12-13 — coordinator — chore/release-v1.4.0

- Done: PR #49 (academy name and emblem, lesson files in the program, bulk lesson actions, stored
  file cleanup, clickable cards, course language) is merged; changelog for v1.4.0.
- Deploy: migrations `0008_course_language` (new column, default UZ) and `0009_academy_name` (renames
  the stored platform name only where it is still "Sino Education"). No new env to set.
- Next: the user approves the `production` deployment of tag `v1.4.0`. After it: set the language of
  the Russian and English courses (all existing ones are marked Uzbek).
- Blockers / questions: none.

## 2026-12-13 — coordinator — feat/academy-brand-and-content-tools

- Done: (1) academy name and larger emblem everywhere (`Brand`, `PLATFORM_NAME`); (2) lesson files
  managed inside the course program (`MaterialsPanel`), lesson delete, bulk delete / move / publish
  (`BulkBar`, client-side over the existing endpoints); (3) stored files are removed with their
  material (`MaterialFilesService`); (4) `card-link` for clickable cards; (5) course language.
- Tests: unit, API e2e and all Playwright specs; checked in a browser at 375, 768, 1024 and 1280 px.
- Deploy: migrations `0008_course_language` and `0009_academy_name` (both additive / data only). No
  new env. Files orphaned by deletes made before this release stay on the disk.
- Local tip: `API_URL` is baked into the web build (rewrites), so set it for `next build`, and set
  `E2E_API_URL` for the acceptance specs, when the API is not on :4000.
- The SMS text still says "Sino Education": Eskiz must approve a template first (USER_ACTIONS).
- Next: merge, release PR v1.4.0, tag; the user approves the `production` deployment.
- Blockers / questions: none.

## 2026-12-13 — coordinator — chore/release-v1.3.0

- Done: PR #47 (public/private courses, lesson file viewer) is merged; changelog for v1.3.0.
- Tested the whole Office chain locally with the worker image built from `main` and a 768 MB limit:
  admin upload -> Redis queue -> LibreOffice -> viewer took 1.7 s for a 12-slide .pptx; a damaged
  .pptx shows the error with the download link; the viewer endpoints answer 401 without sign-in.
- Deploy: migration `0007_course_visibility` (additive) and a larger worker image; no new env to set.
  There is no staging server: merging to `main` only builds the images.
- Next: merge the release PR, then with the user's explicit yes tag `v1.3.0` on `main` and approve
  the `production` deployment. After it: open an uploaded .pptx as a student on the live site.
- Blockers / questions: none.

## 2026-12-13 — coordinator — feat/course-visibility-and-viewer

- Done: (1) courses are PUBLIC or PRIVATE (admin form, list filter); students see public courses they
  do not have on the dashboard with module/lesson counts and a request button; a private course is
  404 without access and cannot be requested. (2) PDF, Word, PowerPoint, Excel and text files open in
  the lesson page (`DocumentViewer`, pdf.js); Office files become PDF in the worker (LibreOffice).
- Tests: unit, API e2e and Playwright specs for both. Tried in a browser with a .pptx at desktop and
  375 px. LibreOffice in the built worker image converted .pptx, .docx and .xlsx with 768 MB of memory.
- Not tried: the whole chain upload -> Redis queue -> worker -> viewer in one run (parts tested apart).
- Next: PR -> CI -> merge (user's yes), check an uploaded .pptx on staging, then release. Needs
  migration `0007_course_visibility` and the new worker image (about 360 MB larger).
- Blockers / questions: none. On a PC without LibreOffice (`SOFFICE_PATH`) Office files show the
  download link instead. Do not run Docker builds and Playwright together on a 16 GB PC.

## 2026-12-13 — coordinator — chore/release-v1.2.0

- Done: PR #45 (module file uploads, progress inside the module, cover upload fix) is merged;
  changelog for v1.2.0. No migration, env or infra change since v1.1.0.
- Next: merge the release PR, then with the user's explicit yes tag `v1.2.0` on `main` and approve
  the `production` deployment. After it: upload a real cover and a .pptx on the live site.
- Blockers / questions: none.

## 2026-12-13 — frontend-admin — feat/module-file-uploads (on top of fix/cover-upload-purpose)

- Done: files dropped on a module (or picked) become lessons whatever their type: video, PDF,
  PowerPoint, Word, Excel, ZIP, TXT, CSV (FILE material) and images (IMAGE material). The type comes
  from the extension (`uploadMimeType` in shared), because Windows reports none or another one for
  .pptx, .zip and .csv. `uploadFile` reports progress; the unused `adminUpload` is gone.
  Upload progress is shown inside the module the files were added to (also when collapsed).
- Tests: shared 31, web 246, `course-builder.spec.ts` against a local API; cover upload checked too.
- Next: PR #45 -> CI -> merge (contains the cover fix), then release.
- Blockers / questions: none. Documents have public unguessable links, unlike private videos.

## 2026-12-13 — frontend-admin — fix/cover-upload-purpose

- Done: admin uploads through `FileUploadField` (course cover, teacher photo, certificate background,
  question image, lesson image/file) failed with `VALIDATION_FAILED`: the forms sent purposes such as
  `course-cover`, the API accepts only `IMAGE` | `FILE`. The field now derives the purpose from its
  `image` prop, `uploadFile` is typed with `UploadPurpose`, and the image picker lists only
  jpeg/png/webp/gif. Test: `FileUploadField.spec.tsx`.
- Next: PR → CI → merge, then release so production gets the fix. Not tried in a browser.
- Blockers / questions: none.

## 2026-12-12 — coordinator — chore/release-v1.1.0

- Done: changelog for v1.1.0 (intro video upload, one-page course builder). No migration.
- Tested locally with the uploads sent straight to the API, as Caddy does: generated MP4s of 19 MB,
  350 MB and 1.9 GB upload, move between modules and play with seeking.
- Known: opening the web dev server directly, the Next.js `/api/v1` proxy cuts uploads at 10 MB
  (`middlewareClientMaxBodySize`). Production is not affected: Caddy routes `/api/*` to the API.
- Next: merge, tag `v1.1.0` (user's yes), approve `production`, upload one real video on the site.
- Blockers / questions: none.

## 2026-12-12 — coordinator — feat/course-builder (on top of feat/intro-video-upload)

- Done: the course's Program tab is a one-page builder. Modules and lessons are added by typing a
  name + Enter; videos dropped on a module (or picked) become lessons, one upload at a time with
  progress and retry; lessons are renamed in place and dragged between modules ("Move to…" on
  phones). New lessons get 4 empty practices.
- API: `PATCH /admin/lessons/:id/move { moduleId, position? }` (same course only);
  `POST /admin/modules/:id/lessons` accepts `practiceTitles[]`. No migration.
- Tests: `e2e/acceptance/course-builder.spec.ts` drags with the real mouse.
- Next: merge the intro video PR first, then this one. Idea: import the 24 questions from Excel.
- Blockers / questions: none.

## 2026-12-12 — coordinator — feat/intro-video-upload

- Done: the course form's intro video can be uploaded from the computer (or stay a link).
  `POST /admin/files/video?visibility=public` stores it under `uploads/` and returns a `url`;
  without the query it is still a private lesson video. `GET /files/...` streams mp4/webm with
  Range support. Admin `Field` no longer stretches next to a field with a hint (title / URL name).
- Same upload path on purpose: Caddy's 2 GB limit matches it exactly, and a deploy copies the
  Caddyfile without reloading Caddy.
- Next: review and merge the PR.
- Blockers / questions: none.

## 2026-12-11 — coordinator — feat/launch-prep (accounts)

- Done: creating a student needs only login + password; the student enters name and phone on
  first sign-in (cabinet redirects to the profile; exam start answers 403 `PROFILE_INCOMPLETE`
  without a name). Migration 0006 `User.profileCompletedAt`. Phone is now editable in the profile.
  ADMIN resets any user's password (`POST /admin/users/:id/password`, button on the student page,
  audited, signs them out). Staff profile page `/admin/profile` (name, phone, change password);
  account menu links to it.
- Next: staff accounts have no create/list UI (only the `create-admin` CLI); add if needed.
- Blockers / questions: none.

## 2026-12-11 — coordinator — feat/launch-prep

- Done: error logging for the first server. api/worker write daily-rotated JSON log files
  (`app.*`, `error.*`, pino-roll) and web writes server errors to `error.<date>.log`, all under
  `/opt/onlinedars/logs/<service>` (bind mounts, survive deploys; `deploy.sh` creates them). Web
  Sentry (`@sentry/nextjs`, server + browser, DSN read at runtime) and `app/error.tsx` /
  `global-error.tsx` with the digest as an error code; `SENTRY_ENVIRONMENT`. Docs: DEPLOYMENT
  "Logs", DECISIONS, USER_ACTIONS (Sentry).
- Committed everything that was only on this PC (the 2026-12-10 entries below) on
  `feat/launch-prep` and pushed. `.claude/launch.json` (PC-specific) was left uncommitted.
- Cleanup: deleted the offline demo, the unused `lib/auth/server.ts` helper, the unused
  `@aws-sdk/client-s3` dependency, `public/.gitkeep`, and payment leftovers in the stack skill,
  agent descriptions, PR template, CI comment and k6 config.
- Tests: shared 25, API unit 410, web 205, lint + typecheck clean. Built API run in production mode
  wrote 500s to `error.*.log` with stack traces and redacted the auth header. Web production build
  not run locally (another session's dev server was using `.next`); CI builds the images.
- Next: CI green → merge PR; then first server install (`server-setup.sh`, GitHub environment
  secrets incl. `ENV_FILE` with `SENTRY_DSN`/`SENTRY_ENVIRONMENT`). The user has **one** server:
  decide whether it is production only (deploy by tag) or staging.
- Blockers: none.

## 2026-12-10 — coordinator — feature-completeness check (working tree, NOT committed)

- Checked every spec item (docs/SPEC_uz.txt) against the app; all v1 features exist (payments and
  sign-up were replaced on purpose by admin-granted access and admin-created accounts).
- Ran everything locally on a separate `onlinedars_test` DB: API e2e 84/84, Playwright full-stack
  15/15, smoke 50/50 (one smoke test is timing-sensitive on a loaded PC; passes 8/8 alone), unit
  tests shared/api/web all green, lint + typecheck clean. Swept every API GET route as admin,
  content manager and student (no 5xx, roles correct) and every admin/cabinet/public page.
- Fixed: lesson preview / unknown course pages answered 200 instead of 404 (loading skeletons moved
  to pages that never 404); sign-in rate limit per IP + account so a classroom on one IP isn't
  locked out, plus web retry on temporary refresh failures; production stack without MinIO
  (uploads volume, FILES_PUBLIC_URL, files backup), `create-admin` command for the first admin.
- Next: commit/push (needs the user's go-ahead), then server + domain (USER_ACTIONS).

## 2026-12-10 — coordinator — Sino Education rebrand + loading performance (working tree, NOT committed)

- Done: demo scenario `docs/DEMO_SCENARIO.md`; brand renamed to **Sino Education** with the client's
  round logo (`public/brand/`, favicon, `BrandLogo`) and logo colours (navy primary, azure
  `brand-sky`, gold `brand-gold`, `brand-navy` footer). Loading: shared package bundled from
  source (≈ −76 kB JS on most pages), per-panel UI texts (`ClientIntlProvider`), `next/image` for
  covers/avatars with `NEXT_PUBLIC_IMAGE_HOSTS`, public loading skeletons. Details in DECISIONS.
- Tests: web 29 files pass (incl. new `client-namespaces.spec.ts`), lint + typecheck clean,
  production build checked in the browser for public, cabinet, admin and login.
- Certificate PDFs now work locally: stored via `STORAGE_DRIVER` (local disk here), worker runs with `pnpm dev`; all 13 demo certificates have PDFs.
- Certificates now use the academy's own design (their sample image as background; name, course, dates, hours, ID and QR printed on it). Shared HTML `SINO_CERTIFICATE_HTML`, new placeholders, `qrcode` dependency, admin preview scaled to fit with the default frame. Local DB template "Standart shablon" updated and all 13 demo PDFs remade. Details in DECISIONS.
- Next: set repo variable `IMAGE_HOSTS`; confirm certificate details with the academy (USER_ACTIONS → Certificates). On other PCs/staging the existing "Standart shablon" row keeps the old HTML until an admin pastes the new one (or the DB is re-seeded). API e2e not re-run (needs CI).
- Blockers: none. Everything since the last commit is still only on this PC.

## 2026-12-10 — coordinator — private lesson videos (working tree, NOT committed)

- User's request: upload lesson videos that only students with access can watch; no git for now.
- Done (details in DECISIONS 2026-12-10 "Private lesson videos"):
  - API: `POST /admin/files/video` (mp4/webm ≤ 2 GB, temp file, private `videos/` key),
    `LessonMaterial.videoKey` + migration `0005_private_video` (applied to the local dev DB),
    `media` module: `POST/DELETE /media/session` (httpOnly `od_media` cookie, 15 min) and
    `GET /media/materials/:id` (Range, access check on every request). Storage drivers gained
    `putFile` / `stat` / `readRange` (local, memory, S3 with streamed signed PUT + Range GET).
    Student lesson, preview and admin material responses carry `videoStreamUrl`, never the key.
  - Web: material editor "Fayl yuklash / Havola" switch with upload progress
    (`VideoUploadField`), `ProtectedVideo` player + `useMediaSession` (renews every 10 min,
    retries once on error and resumes at the same second), i18n uz/ru/en.
  - Infra: Caddy allows 2 GB only on `/api/v1/admin/files/video`; Node request timeout 60 min.
  - `.claude/launch.json`: added `web-video` (port 3004, API_URL → API on 4001) for local checks.
- Tests: API unit 382, API e2e 84 (incl. new `media.e2e-spec.ts`, run locally against the dev DB),
  web unit 183, shared 25; lint + typecheck clean. Browser: admin uploaded a webm to the SMM
  course's first lesson ("Yopiq test video" material is still there), student@ played and seeked
  it (206), the same URL without the cookie → 401, storage key not in the page.
- Next: device/session limit and moving watermark (the rest of the "now" plan), delete stored
  video files when a material is removed, Playwright flow for upload + playback.
- Blockers: none. Before production, make sure the bucket policy grants anonymous reads only on
  `uploads/*` (never `videos/*`).

## 2026-12-10 — coordinator — UI languages uz/ru/en (working tree, NOT committed)

- Done: web UI in Uzbek (default), Russian and English. `src/i18n/config.ts` (locales, cookie
  `NEXT_LOCALE`, Accept-Language fallback), `request.ts` resolves per request; new
  `LanguageSwitcher` in the public header (desktop + mobile menu), cabinet, admin and auth layout.
  `messages/ru.json`, `messages/en.json` (full translations, ICU plurals for Russian).
- Tests: `src/i18n/config.spec.ts` (locale resolution + all catalogs have the same keys and ICU
  arguments), `language-switcher.spec.tsx`. Web lint, typecheck, 168 tests pass. Browser: ru via
  Accept-Language, switch to en on /courses and /admin, mobile admin header.
- Next: have a native speaker review ru/en wording; decide whether emails/SMS/certificate PDF need
  languages too (API side, still Uzbek). New UI keys must go into all three files.

## 2026-12-10 — coordinator — admin-only accounts (working tree, NOT committed)

- User's decision: **no public sign-up.** Only an ADMIN creates accounts and picks the courses.
  - API: `POST /admin/students` (ADMIN) `{ fullName, email?, phone?, password, courseIds[] }` creates a
    STUDENT + enrollments in one transaction; audit `USER_CREATED` (no password) + `ENROLLMENT_GRANTED`
    per course; notifications. `POST /auth/register` and `AuthService.register` removed; OTP requests
    accept only `VERIFY_PHONE`. Shared: `registerSchema` → `createStudentSchema`.
  - Web: Talabalar → «Talaba qo'shish» dialog (login, first password, course checkboxes) → opens the
    student page. Register page/form and all sign-up links removed; `/register` redirects to `/login`;
    login shows "the admin opens your account".
  - Tests: API unit (students create, auth seeded users), e2e specs seed users via `test/users.ts`,
    Playwright `registerStudent` → `createStudent` (admin API) + new UI flow test.
  - Docs: CLAUDE.md rule 7, DECISIONS, ROUTES, ADMIN_GUIDE_uz §14, TEST_FLOWS §4.
- Checks: shared 24, API unit 353 + lint + typecheck, web 155 + lint + typecheck. Browser: created a
  test student (`sinov.admin-create@test.onlinedars.uz`, local dev DB) with a course; it signs in and
  sees only that course; unknown logins get 401. Not run: API e2e and Playwright (need CI/Docker).

## 2026-12-10 — coordinator — docs/admin-guide-server-reqs (working tree, NOT committed)

- **Not committed or pushed, by the user's request ("do not use git").** All changes below live
  only in `D:\dev` on this PC. Before switching PCs, ask the user whether to commit them on a new
  branch (e.g. `feat/ui-refresh`); the current branch is the docs PR #32 branch.
- Done: UI refresh across all panels, rules in new `docs/DESIGN.md`:
  - Theme: brighter blue, teal accent, tint backgrounds, soft shadows, rounder shapes, Plus Jakarta
    Sans, small text one step larger. Primitives (button, input, card, dialog), admin controls and
    tables, cabinet helpers; cards and headings updated app-wide.
  - Course page: new header (facts, instructor, cover/illustration, student progress), program
    with module bars and completed/current/locked lessons, material-type icons, coloured access
    banners, certificate sample. Catalog and cabinet course cards, home page (hero illustration,
    steps, CTA), page headers, FAQ, teachers, directions, verify, auth pages, footer.
  - `AccountBar` (profile → panel link → logout) in public, cabinet and admin top bars; cabinet and
    admin had no logout before.
  - API: public course outline lessons carry `materialTypes` (types only) + unit test.
  - No people/animal imagery; teacher photos → initials on course and teachers pages.
- Checks (local): web unit 154, API unit 349, web lint + typecheck, API typecheck + lint (courses),
  prettier. Checked in the browser: home, catalog, course page (visitor + enrolled student, desktop
  - 375 px), cabinet, admin, login. Not run: Playwright / e2e (selectors kept; `data-testid`s
    unchanged except new ones).
- Next: decide commit/branch; run Playwright smoke + full-stack in CI; check remaining inner
  screens (lesson, practice, exam, admin editors) against `docs/DESIGN.md` — they got the shared
  styles but no per-page polish.
- Later the same day: inner screens polished too (still uncommitted): cabinet course tree, lesson,
  practice player + question types + result, exam status/runner/result, admin program editor,
  practice board, question list, badges. New helpers `BackLink`, `Pill`, `IconTile`, `ScoreCard`
  (`features/cabinet/ui.tsx`, documented in `docs/DESIGN.md`). Checks: web unit 154, typecheck,
  lint, prettier; checked in the browser at 1280 px and 375 px. Practice/exam result screens are
  covered by unit tests only (not submitted in the browser to keep the dev DB clean).
- Note: `packages/shared` must be rebuilt (`pnpm --filter @onlinedars/shared build`) for the API
  typecheck to see `materialTypes`.

## 2026-11-24 — coordinator — feat/admin-access-requests

- Business change (user's decision): **courses open only by admin permission; online payments removed completely.** CLAUDE.md rule 8 rewritten; details in `docs/DECISIONS.md` (2026-11-24).
- Student: course page "Kirish so'rash" → pending / rejected (with reason) / "Kursni ochish"; cabinet "Kirish so'rovlari". Admin: "Kirish so'rovlari" queue (approve, reject with reason), dashboard tile "Kutilayotgan so'rovlar"; the direct grant on the student page still works and closes an open request. All decisions audited + notified.
- Removed: Payme/Click, orders, payments, re-check job, checkout, payment history, admin payments, course price/free flag, price filter, revenue, payment settings, payment k6 script, CI Payme/Click env.
- DB: migration `0003_admin_access_only` (drops Order/Payment + price columns, adds AccessRequest; old PURCHASE/FREE enrolments → ADMIN). Run `pnpm db:migrate` after pulling. Demo seed rewritten (requests in every status).
- Checks (local): API unit 336 + e2e 68, web unit 144, Playwright smoke + full-stack 65 (test DB), lint/typecheck/prettier clean.
- Next: merge this PR (after #23/#24, or resolve small doc conflicts in TASKS/USER_ACTIONS/HANDOFF); update `docs/TEST_FLOWS.md` for the new flow; re-seed the dev DB (`pnpm db:migrate`, then the demo seed only adds to existing data).
- Note: PR #24 (Netlify/Render demo) sets no payment env vars, so it still fits; its `render.yaml` sets `PAYMENT_RECHECK_INTERVAL_MINUTES`, which is now unused (harmless; drop it when merging).

## 2026-11-23 (end of day) — coordinator — docs/public-repo-protection (PR #23)

- **State:** `main` has everything from today (PRs #14, #18, #19–#22 merged). The repo is now **public** (free CI/CD) and `main` is **branch-protected**: PR + 9 green checks required, enforced for admins, no force push / delete.
- **First thing next session:** check PR #23 (this branch, docs only: DECISIONS, USER_ACTIONS ticks, ROUTES preview route, this entry). Merge it when all 9 checks are green — the user approves merges per PR, so ask first. Also confirm the CI re-run on `main` (run 45168793140) finished green; Playwright smoke was still running at hand-off.
- **Done today:** Playwright mock fix; login/register redirect fix; admin pages read the real API fields; staff can't enrol; audit overrides (12 → 3 unreachable); REDIS_URL optional; content-manager dashboard; ROUTES.md merged; intro video + free preview lessons (migration 0002); RichText SSR fix; `pnpm db:seed:demo`.
- **This PC (D:\dev):** Docker Postgres on **5433** (`POSTGRES_PORT`), `STORAGE_DRIVER=local`, pnpm installed globally. The local DB has the demo data. Docker's disk (~11 GB) is still on **C:** (C: filled up once and crashed a build) — the user should move it via Docker Desktop → Settings → Resources → Advanced → Disk image location. Dev servers start from `.claude/launch.json` (untracked, local only).
- **Rules learned:** run `@fullstack` Playwright only against the test DB (`onlinedars_test`), never against the dev servers (it creates courses/users there). Merge conflicts between parallel PRs tend to be in `uz.json` / `DECISIONS.md` (keep both sides).
- **Open / next:**
  - Dependabot: ~14 PRs open. The Prisma bump (#7) fails CI (needs code changes); hold the Postgres 19 / Redis 8 image bumps for a planned DB upgrade; review majors one by one. Optional: group Dependabot updates monthly in `.github/dependabot.yml`.
  - Backlog in `docs/TASKS.md`: protected video hosting (needs a provider account); optionally give demo courses intro videos / preview lessons in the demo seed.
  - **Deployment** is the remaining stage (server, GitHub environments + secrets, backups, monitoring) — see `docs/USER_ACTIONS.md` and `docs/DEPLOYMENT.md`.
  - User decisions still open in `docs/USER_ACTIONS.md` (refund policy, exam retake policy, payment provider credentials, production file storage).

## 2026-11-23 — coordinator — PRs #19, #20, #21 + feat/demo-seed (new PC: D:dev)

- New PC setup: repo at `D:dev` (user's choice, not C:devonlinedars). A local Windows PostgreSQL holds 5432, so Docker Postgres runs on **5433** (`POSTGRES_PORT` in `.env`). MinIO image is gone → `STORAGE_DRIVER=local`. pnpm installed globally for the user.
- Open PRs (each with green local checks; CI was running when written):
  - **#19** `fix/staff-enrollment`: POST /orders student-only; course page + checkout show staff a notice.
  - **#20** `chore/tech-followups`: security overrides (audit 12 → 3 unreachable), REDIS_URL optional, content-manager dashboard (403 → allowed, no money), merged ROUTES.md.
  - **#21** `feat/course-preview`: intro video + free preview lessons (migration 0002), RichText SSR fix.
  - **demo seed** `feat/demo-seed`: `pnpm db:seed:demo`.
- After #20 and #21 are both merged: add `GET /courses/:slugOrId/lessons/:lessonId/preview` to `docs/api/ROUTES.md`; optionally give demo courses intro videos / preview lessons in the demo seed.
- Lesson learned: run `@fullstack` specs only against the test DB (`onlinedars_test`), never against the dev servers — they create courses and users. A full-stack run also leaves test responses in `apps/web/.next` fetch cache for ~60 s.
- Dependabot: 14 PRs open; cancelled runs were re-run. Prisma bump (#7) fails CI and needs code changes; Postgres 19 / Redis 8 image bumps should wait for a planned DB upgrade.
- Next: user merges #19–#21 + demo seed PR; deployment setup is the remaining stage (docs/USER_ACTIONS.md).

## 2026-11-23 — coordinator — fix/admin-api-fields

- Found by clicking through the admin panel against the real API: the admin UI read field names from its old mock contract, so values showed blank or "—" (dashboard exams, course list lessons/students, student list courses, student profile, all 3 reports, module lesson badges). The payments list and status change used `payment.id` / `payment.course` (the API sends `orderId` / `courseTitle`) and would have broken once real payments existed.
- Fix: `apps/web/src/lib/api/admin/types.ts` now re-exports the API's own types from `@onlinedars/shared` (dashboard, reports, students, payments), and the pages use the real fields; dashboard shows recent exam results (the API sends those, not payments); activity report reads `{ days }`. Unit and Playwright admin mocks updated to the real shapes.
- Verified: each page in the browser against the seeded API; web lint, typecheck, 158 unit tests, admin smoke 12/12.
- Branch is based on `test/acceptance-e2e` (PR #14); merge #14 first.
- Next: other areas may have the same mock-vs-API drift; the cabinet and public pages were checked by the full-stack acceptance specs, the admin pages only partly.

## 2026-11-23 — qa — test/acceptance-e2e (finished, PR to main)

- Merged `main` (after PR #2) into the branch; HANDOFF conflict resolved by keeping both entries.
- Done: `e2e/playwright.config.ts` — acceptance specs run on desktop only, `acceptance/mobile-*.spec.ts` on mobile only. New specs: `admin.spec.ts` (§13.3 course created in the UI, edited; §13.4 counters, publish gate, 5th practice / 7th question / incomplete publish refused by the API, publish from the UI), `learning.spec.ts` (§13.5–13.8 locks, viewed + practices, progress 100 %, exam unlock, failed then passed attempt, one certificate, no retake, PDF 200/409 + other user 404, cabinet list, `/verify` valid + not found), `payment.spec.ts` (§13.9 checkout UI → Payme redirect intercepted, forged success return grants nothing, CheckPerform wrong amount → -31001, Create → Perform, repeated Perform idempotent, result page "paid", one enrollment, payment history), `mobile-cabinet.spec.ts` (§13.10 at 375px, no horizontal scroll).
- Bug found and fixed: login/register stayed on the auth page after success (`router.refresh()` right after `router.replace()` cancelled the navigation) — `features/auth/login-form.tsx`, `register-form.tsx`.
- Verified locally (Docker Postgres on 5433 + Redis, built API + web): `@fullstack` 11/11, `@smoke` 53/53, lint, typecheck, unit tests (api 410, web 158, shared 24).
- Next: watch the first CI run of the "Playwright full-stack (acceptance)" job; dedupe `docs/api/ROUTES.md` (still has several agents' copies; note `/courses/:slugOrId`).
- Blockers / questions: none.

## 2026-11-23 — qa — test/acceptance-e2e (paused, WIP)

- Paused on the coordinator's instruction (user stopping). Work is committed as `wip:`; nothing ran in CI yet for the new parts.
- Merged `origin/feat/phase-1-integration` twice (FILE_REQUIRED fix, ubuntu-24.04 runners). The last CI run before my changes (45099388320): lint, unit, API e2e, build, docker, audit green; Playwright smoke was still running when I paused.
- Done (not yet run in CI):
  - `.github/workflows/ci.yml`: new job `playwright-fullstack` ("Playwright full-stack (acceptance)", ubuntu-24.04, postgres:16 + redis:7, db generate/migrate/seed, build, `E2E_API=1 … --grep @fullstack`, test-only JWT/Payme/Click keys, STORAGE_DRIVER=memory, console SMS). Existing jobs unchanged.
  - `e2e/acceptance/support.ts`: helpers (API calls, register/login, browser sign-in via the /api/v1 proxy + `od_role` cookie, building a 4×6 lesson / published course through the admin API, perfect answers from admin question data, Payme JSON-RPC calls with Basic auth).
  - `e2e/acceptance/auth.spec.ts`: §13.1 register (email) in the UI → cabinet → profile; login form incl. a wrong password; §13.11 ownership/role denial through the API (other user's order, not-enrolled course/lesson, admin routes 403, anonymous 401) + middleware keeps a student out of /admin.
  - `e2e/acceptance/catalog.spec.ts`: §13.2 catalog search → course page; empty search state; checkout opens by course id.
  - API fix (mismatch): `GET /courses/:slug` now also resolves by id (`CoursesService.getPublicBySlug`, checkout passes the course id); unit test in `courses.service.spec.ts` (passes locally).
- Left (next steps, in order):
  1. `e2e/playwright.config.ts`: add `testIgnore` for `acceptance/**` in the mobile project (except a `acceptance/mobile-cabinet.spec.ts` smoke) and ignore that mobile spec in desktop.
  2. Write `admin.spec.ts` (§13.3 create/edit course, module, lesson in the UI; §13.4 counters, 5th practice / 7th question rejected via API, publish disabled until 4×6, then publish), `learning.spec.ts` (§13.5–13.8: viewed + practice in the UI, rest via API with perfect answers, lock/progress checks in the course tree, exam unlock, failed then passed attempt, certificate listed, `/verify/{id}` valid, PDF 200 or 409 CERTIFICATE_PDF_PENDING, other user's PDF 404), `payment.spec.ts` (§13.9: UI checkout → intercept the Payme redirect, `?orderId=&status=success` alone grants nothing, CheckPerform → Create → Perform, poll page shows paid, course in cabinet, duplicate Perform → one enrollment), `mobile-cabinet.spec.ts` (§13.10).
  3. Run `pnpm lint typecheck test build` locally, push, watch CI, fix web↔API mismatches the specs reveal (≤6 iterations), `test.fixme` what can't pass.
  4. Dedupe `docs/api/ROUTES.md` into one document (note the new `/courses/:slugOrId`).
  5. Tick qa items in TASKS.md (none ticked yet).
- Known limits: certificate PDFs use their own S3 storage (not STORAGE_DRIVER), so in CI the PDF stays pending (no worker, no MinIO); specs must accept CERTIFICATE_PDF_PENDING. Static check done: web `learning-types.ts` is type-identical to the shared learning schemas.
- Blockers / questions: none.

## 2026-11-23 — coordinator — feat/phase-1-integration (paused by the user)

- **State:** Phase 0 + all six Phase 1 branches are merged into `feat/phase-1-integration`. Local: lint, typecheck, build, 591 unit tests pass (api 409, web 158, shared 24). CI: API e2e 70/70 against Postgres, build and all Docker images pass. Playwright smoke failed only because `ubuntu-latest` became 26.04; all jobs are now pinned to `ubuntu-24.04` (commit 7aee946) and that CI run had not finished when work paused — check it first.
- **PR #1** (`feat/phase-0-foundation` → `main`) is green and waits for the user to merge (agents were not permitted to merge into `main`). After it, open a PR `feat/phase-1-integration` → `main`.
- **qa** is on `test/acceptance-e2e` (from the integration branch): full-stack Playwright specs for spec §13 (tag `@fullstack`) and a CI job with Postgres/Redis. Read its HANDOFF entry on that branch for what's written, what passed and what's left; continue there, then merge it into the integration branch.
- **Fixes made during integration:** one `refundPolicy` setting shared by settings and payments (`PaymentRefundPolicy` normalises REVOKE_ACCESS/KEEP_ACCESS); admin and cabinet API calls use the shared `authFetch`/`getSession` (no second refresh loop); `POST /admin/files` without a body → FILE_REQUIRED; one vitest config (node + jsdom projects) and one Playwright config (desktop + mobile, `E2E_API=1` for the real API; mobile skips `e2e/public/**` for now).
- **Known follow-ups:** certificates use their own S3 storage instead of `modules/files` StorageService (unify); `REDIS_URL` should be optional in config; high audit advisories (postcss via next, effect/deepmerge-ts via prisma) need overrides or upgrades; `docs/api/ROUTES.md` has several agents' copies appended (qa was asked to dedupe); see Requests in `docs/TASKS.md`.
- **User to-dos:** `docs/USER_ACTIONS.md`.

## 2026-11-23 — coordinator — feat/phase-0-foundation

- Overnight autonomous run (user asleep, said carry on without confirmation; merge to `main` only after green CI).
- Phase 0: PR #1 (`feat/phase-0-foundation` → `main`) open. CI: lint, typecheck, unit, API e2e + migrations, build, Playwright smoke PASS; Docker image builds fail (`@onlinedars/shared` dist not built in image) and the audit job blocks. devops is fixing on `chore/ci-fix`; merge that into phase-0, then merge PR #1 when green.
- Phase 1 in progress, one branch per agent, all based on `origin/feat/phase-0-foundation`: `feat/content-api`, `feat/learning-api` (also owns admin `/admin/students*`), `feat/payments-api`, `feat/web-public` (also owns `src/lib/auth/**`, `src/middleware.ts`, `src/lib/api/client.ts`), `feat/web-student`, `feat/web-admin`.
- Shared API route contract: `docs/api/ROUTES.md` (each Phase 1 branch adds it).
- i18n: each frontend agent writes only its own namespaces in `apps/web/messages/uz.json`; expect easy merge conflicts there.
- If you continue on another PC: check which Phase 1 branches exist on GitHub (`git ls-remote --heads origin`), read each branch's HANDOFF entry, resume unfinished agents on their branch, then integrate: merge phase-1 branches one by one into an integration branch off `main`, fix conflicts, run `pnpm lint typecheck test build`, push, wait for CI, merge.
- Usage limit hit once around 01:00; all agents were resumed afterwards.

## 2026-11-23 — backend-payments — feat/payments-api

- Route contract: implemented exactly as given by the coordinator (saved in `docs/api/ROUTES.md`). Additive differences only: `POST /orders` paid response also has `enrolled:false, currency, provider, status` and free response is `{enrolled:true, courseId}`; `/admin/payments` also takes `userId, minAmount, maxAmount, page, pageSize`; `PATCH /admin/payments/:id/status` → `:id` is the orderId; extra `POST /me/notifications/read-all`.
- Done: orders (amount from DB, free → direct enrollment, open-order reuse, Payme/Click redirect URLs from config), order status poll + own history, Payme Merchant API (all 6 methods, Basic auth, Payme error codes, 12 h timeout, refund via CancelTransaction), Click Prepare/Complete (MD5 sign, Click error codes), idempotent fulfilment (row lock + conditional update; status + enrollment + notification in one transaction), REFUND_POLICY (revoke|keep, default revoke), worker `payment-recheck` job (BullMQ, in-process fallback without REDIS_URL, provider check behind `PaymentStatusChecker`), admin payments list/filters + restricted status change with AuditLog, global `AuditService` + `GET /admin/audit-logs`, in-app notifications + no-op email/SMS channels. Docs: `docs/api/payments.md`.
- Schema: **no Prisma changes**. New dep: `bullmq` in apps/api. New env vars (optional) in `.env.example` + `apps/api/src/config/env.ts`. New error codes `COURSE_NOT_PURCHASABLE`, `PAYMENT_PROVIDER_UNAVAILABLE`, `INVALID_STATUS_TRANSITION` (shared + uz.json). Shared zod schemas extended in `packages/shared/src/schemas/payments.ts`.
- Verified locally: lint, typecheck, unit tests (api 138 incl. ~80 payments/notifications/audit), build. Only in CI (no Docker/Postgres here): `apps/api/test/payments.e2e-spec.ts` (Payme + Click full flows over HTTP, duplicates, amount mismatch, ownership, admin + audit) and the real row locks.
- Next: watch CI e2e; wire a real `PaymentStatusChecker` / email provider when credentials exist; sandbox runs (docs/USER_ACTIONS.md).
- Blockers / questions: refund policy confirmation, provider test credentials (USER_ACTIONS). Requests to backend-content / frontend-public / frontend-admin / backend-learning added in docs/TASKS.md.

## 2026-11-23 — backend-learning — feat/learning-api

- Route contract: exactly as the coordinator's list, saved in `docs/api/ROUTES.md`. Additions: `GET /me/exam-attempts/:attemptId`, `PUT /me/exam-attempts/:attemptId/answers` (autosave), `POST /admin/certificate-templates/preview`. Practice "start" = `GET /me/practices/:id` (attempt row is created on submit).
- Done: modules `progress` (course tree + locks, lesson view, material viewed, practices with server grading of all 5 types, lesson/course progress, student dashboard), `exams` (admin config + question pool CRUD, unlock after required lessons, timed attempts with 30 s grace, autosave, auto-grade, results), `certificates` (auto-issue once per user+course, `OD-XXXX-XXXX-XXXX` IDs, BullMQ `certificate-pdf` job processed in the worker or inline without REDIS_URL, Puppeteer + S3 behind interfaces, public verify, owner-only PDF download, admin templates CRUD + preview), `reports` (admin dashboard, course/exam/activity reports), `students` (admin list/profile, grant/revoke access with AuditLog). Shared types in `packages/shared/src/schemas/learning.ts`; 6 new error codes + uz messages; `PUPPETEER_EXECUTABLE_PATH` in `.env.example`.
- Schema changes: none (no migration).
- New deps (apps/api): bullmq, puppeteer-core, @aws-sdk/client-s3 (see DECISIONS).
- Verified locally: lint, typecheck, unit tests (api 215 incl. ~140 new), build (`dist/main.js`, `dist/worker.js`); built API boots without DB/Redis and serves all learning routes in OpenAPI; verify returns 404 `CERTIFICATE_NOT_FOUND`, `/me/*` 401 without a token. `test:e2e` skips cleanly without DATABASE_URL.
- Only verified in CI: `apps/api/test/learning.e2e-spec.ts` (16 tests against the seeded demo course), the raw SQL in reports/advisory lock, real BullMQ + Chromium rendering.
- Next: coordinator to unify `CertificateStorage` with backend-content's StorageService; watch the first CI run of the e2e spec.
- Blockers / questions: see `docs/USER_ACTIONS.md` (Chrome path for local PDFs; confirm retake/timeout policy with the client).

## 2026-11-23 — backend-content — feat/content-api

- Routes: exactly the backend-content part of the coordinator's contract (saved as `docs/api/ROUTES.md`), plus additive extras: `GET /admin/{directions,teachers,faq}/:id`, `GET /admin/questions/:id`, `PATCH /admin/lessons/:id/materials/reorder`, `PATCH /admin/lessons/:id/practices/reorder`, `PATCH /admin/practices/:id/questions/reorder`, `GET /settings/public`, `GET /files/:year/:month/:name` (local storage driver only). Completeness returns the contract fields `{practices, required, questionsPerPractice[], ready}` plus `lessonId, isPublished, questionsRequired, totalQuestions`; DELETE practice/question returns 200 `{deleted, lessonUnpublished}`.
- Done: Nest modules courses (public + admin), modules, lessons (+ materials, completeness, publish/unpublish), practices, questions (5 types, options, explanation), directions, teachers, faq, files (StorageService: S3 SigV4 / local disk / memory), settings (ADMIN, audit-logged). 4×6 limits in services + DB-trigger error mapping, publish rules, course publish/delete rules, answer-stripping mapper for backend-learning. Shared zod schemas: `packages/shared/src/schemas/{catalog,content-admin,files,settings}.ts`. New error codes: SLUG_TAKEN, COURSE_INCOMPLETE, COURSE_NOT_DELETABLE, REORDER_MISMATCH, FILE_REQUIRED, FILE_TOO_LARGE, FILE_TYPE_NOT_ALLOWED (+ uz.json).
- Schema changes: none (no migration).
- Verified locally: shared + api lint, typecheck, unit tests (api 164, shared 22), `nest build`; built API booted without a DB: all routes in OpenAPI, admin route → 401, unknown file → 404. Full-repo `pnpm lint && pnpm typecheck && pnpm test && pnpm build` all green.
- CI-only: `apps/api/test/content.e2e-spec.ts` (19 tests, needs Postgres) — skipped locally.
- Next: coordinator merges; watch the content e2e in CI. Follow-ups: rich-text sanitiser library if the client wants richer HTML; optional presigned/private downloads for paid lesson files.
- Blockers / questions: bucket read policy (see USER_ACTIONS). Note: the first WIP commit on this branch was made with `--no-verify` by mistake (files were formatted afterwards).

## 2026-11-23 — frontend-admin — feat/web-admin

- Done: full /admin panel against the agreed API contract. Sidebar shell (drawer below lg) with the menu filtered by role. Pages: dashboard; courses list/create/edit with status draft/publish/hide/archive, free/paid with price typed in so'm and sent as tiyin, sequentialUnlock, direction, teachers, certificate template; program editor (modules + lessons, drag or keyboard reorder); lesson editor (rich text, image/file upload, video URL materials) and publish panel; practices board ("Amaliyotlar n/4", "Savollar n/6", add disabled at the limit, publish disabled until the server says 4×6 is ready); question editor for all 5 types with shared-zod validation; exam config + exam question pool; certificate templates with a sandboxed live preview; students list/detail (grant/revoke access, progress, results); payments with filters and an ADMIN-only status dialog that requires a reason; reports; settings (ADMIN); audit log; directions/teachers/FAQ CRUD. API functions are in `apps/web/src/lib/api/admin/*`; i18n is under `admin.*` in uz.json.
- Tests: 53 Vitest (4×6 counters/disabled states, validation per question type, reorder logic + keyboard/DnD, role menu, payment dialog, ICU validity of every admin message, money/date helpers). 12 Playwright runs (6 specs × desktop/375px) in `e2e/admin/admin.spec.ts`, all `@smoke`, API mocked with page.route. Root lint + typecheck + test + build all green locally.
- Not verified: against the real backend (the API branches were built in parallel), file upload end to end, and the rich-text editor in Safari.
- Next: after `feat/web-public` merges, point `setAdminAccessTokenProvider` at `getSession()` (see Requests in TASKS.md) so one refresh flow runs per tab; then check response shapes against the content, learning and payments APIs.
- Blockers / questions: none for the user.

## 2026-11-23 — frontend-student — feat/web-student

- Done: whole student cabinet under `/cabinet`: sidebar/topbar layout (mobile slide-over menu, unread bell), dashboard (overall progress, stats, last activity, my courses), my courses, course tree with module/lesson locks + progress + exam card, lesson viewer (sanitised rich text/markdown, images, files, YouTube/Vimeo/video, "material viewed" button + auto-mark, 4 practice cards, prev/next), practice player for all 5 types (MC single/multi, TRUE_FALSE, MATCHING click-to-pair + drag, FILL_BLANK inline inputs, IMAGE_BASED) with unanswered warning and graded result + explanations + retry, exam (lock reason, start/resume, server-deadline countdown with skew correction, localStorage autosave, confirm submit, auto-submit at deadline, result), results, certificates (PDF download with session, verify link, polling while the PDF is pending), payment history, notifications (filter, mark read), profile (edit name/email, change password). Typed clients `lib/api/learning.ts`, `lib/api/me.ts`; i18n in uz.json.
- Tests: 43 Vitest (question types, practice flow, exam timer/auto-submit/autosave/storage failures, lock rendering, lesson viewer, content helpers) + 15 Playwright specs x 2 viewports (`e2e/cabinet/*`, API mocked, `@smoke`), all passing. Root `pnpm lint && pnpm typecheck && pnpm test && pnpm build` green.
- Not verified: against the real API (backends built in parallel; contract taken from the `feat/learning-api` / `feat/payments-api` shared schemas). Auth token wiring is pending (see Requests in TASKS.md): against a real API the cabinet shows the login prompt until `configureStudentAuth(authFetch…)` is added.
- Next: after merging web-public + learning/payments APIs: wire `configureStudentAuth` and `useRequireSession`, swap local types for `@onlinedars/shared`, run e2e against the seeded API.
- Blockers / questions: none.

## 2026-11-23 — frontend-public — feat/web-public

- Done: public site + auth + checkout + shared web auth layer. Pages: `/` (hero, steps, directions, recommended courses, CTAs), `/courses` (search, direction + price filters, pagination), `/courses/[slug]` (description, goals, program, teachers, price, Buy/Start, JSON-LD), `/directions`, `/teachers`, `/faq` (FAQPage JSON-LD), `/login`, `/register` (phone + SMS OTP or email), `/forgot-password` (code + new password), `/checkout/[courseId]` (summary, Payme/Click, redirect; with `?orderId=` it polls the order), `/checkout/result?orderId=` (polls), `/verify` + `/verify/[certificateId]`, `robots.txt`, `sitemap.xml`. Public header (responsive menu, session-aware) and footer. Auth layer `apps/web/src/lib/auth` (API documented in `index.ts`), `src/middleware.ts` role redirects with the `od_role` hint cookie. Typed clients `src/lib/api/{public,auth,orders}.ts`.
- Tests: 68 Vitest tests (auth layer: refresh on 401, single flight, failed refresh; middleware rules; order polling PENDING→PAID / FAILED / timeout / fatal; auth forms incl. OTP; checkout form incl. 503 provider; catalog; verify). Playwright: `e2e/playwright.config.ts` + `e2e/public/*`; 11 `@smoke` specs pass locally against the built app with the API mocked; the catalog spec needs the real API (CI only).
- Verified locally: lint, typecheck, unit tests, `next build`, Playwright smoke (chromium). Not verified: pages against the real API (backends are on other branches; shapes follow the coordinator's contract), Playwright in CI with the real API.
- Next: after merging the backend branches, check real response shapes (Requests in docs/TASKS.md: `search` vs `q`, course detail fields, `GET /courses/:id`, `errors.PAYMENT_PROVIDER_UNAVAILABLE`, shared response schemas, `NEXT_PUBLIC_SITE_URL`).
- Blockers / questions: none blocking.

## 2026-11-22 — architect — feat/phase-0-foundation

- Done: Phase 0 foundation. pnpm + Turborepo monorepo (scripts match the devops CI contract), packages/tsconfig, packages/eslint-config, Prettier, Husky + lint-staged. packages/shared (enums, 4x6 constants, error codes, zod schemas). apps/api: NestJS 11, /api/v1, Swagger /api/docs, pino, zod env validation, Sentry (DSN-guarded), /health, worker entry. Full Prisma schema + migration 0001_init (with 4x6 DB triggers) + idempotent seed. Auth (email/phone + argon2, OTP via Eskiz or console, JWT 15m + rotating refresh cookie, sessions, logout, forgot/reset), global JwtAuthGuard + RolesGuard, ownership helpers, users/me. apps/web: Next.js 15, Tailwind v4, shadcn base components, next-intl uz, route-group layouts. infra/docker-compose.yml, infra/backup/pg_dump.sh, README.
- Verified locally: pnpm install, lint, typecheck, test (71 unit tests), build; API boots and answers /health, /api/docs, 401 and 400 without a DB; test:e2e skips cleanly without DATABASE_URL.
- Only verified in CI (no Docker/Postgres on this PC): migrate deploy, migrate diff drift check, seed, and the 20 API e2e tests (incl. DB triggers).
- Next: watch the first CI run on this branch / PR; Phase 1 agents can start (see Requests in docs/TASKS.md).
- Blockers / questions: see docs/USER_ACTIONS.md (Eskiz template approval added). Owner for apps/web/src/middleware.ts is undecided.

## 2026-11-22 — devops — chore/ci-cd

- Done: CI (`.github/workflows/ci.yml`), deploy to GHCR + staging/production over SSH (`deploy.yml`, `.github/actions/ssh-deploy`), Dependabot, PR template, CODEOWNERS; Dockerfiles for web/api/worker, `infra/docker-compose.prod.yml`, Caddyfile, deploy/rollback/backup/server-setup scripts, restore guide, k6 load tests, CHANGELOG, release process docs.
- Next: once the architect's monorepo is on the branch, watch the first CI run (Dockerfiles were never built locally — no Docker on this PC). Then backups (nightly + off-server), monitoring (Sentry releases, uptime → Telegram).
- Blockers / questions: requests to architect/backend-learning/qa in `docs/TASKS.md`; GitHub Environments, branch protection and servers in `docs/USER_ACTIONS.md`; MinIO image plan.

## 2026-11-22 — setup — main

- Done: cloned the repo to `C:\dev\onlinedars`. The old OneDrive copy (`Desktop\platform`) is retired.
- Next: open `C:\dev\onlinedars` in Claude and run Phase 0 with the `architect` and `devops` agents.
- Blockers / questions: none.

## 2026-11-22 — setup — main

- Done: project docs, the onlinedars-stack skill, 9 agent definitions, git/CI/CD/deployment plans; private repo created on GitHub.
- Next: clone into `C:\dev\onlinedars` (outside OneDrive), then run Phase 0 with the `architect` and `devops` agents.
- Blockers / questions: hosting provider (data residency in Uzbekistan) and final stack approval from the client.
