# Changelog

All notable changes to OnlineDars are recorded here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow
[Semantic Versioning](https://semver.org/); each release is a git tag `vMAJOR.MINOR.PATCH`
that deploys to production after approval.

How to release: move the "Unreleased" items under a new version heading with today's date,
commit `chore(release): vX.Y.Z` via PR, then tag `main` (`git tag vX.Y.Z && git push origin vX.Y.Z`).

## [Unreleased]

## [1.14.0] - 2026-12-22

Migration `0018_certificate_outlives_course` runs by itself after the backup (certificates may exist without a course; two new columns). No new settings. **Rolling back:** once a course with certificates has been deleted, roll forward instead: older versions can't read a certificate without a course.

### Added

- "Kursni o'chirish" (delete course) now asks: **archive** or **delete for good**. An administrator can delete a course that has students or certificates, after ticking that it can't be undone. The students' access, progress and results go with it; **issued certificates stay valid** and can still be downloaded, checked and made again. Every delete is in the audit log.

### Changed

- The whole site fits phones from 320 px wide, upright and sideways: admin tables become cards, dialogs and menus stay on the screen, buttons are bigger on touch screens, and tapping a field no longer zooms the page.
- Phone menus show the three languages side by side, and "Kabinet", "Mening profilim" and "Chiqish" as rows.
- Modules and lessons can be reordered on a phone with arrows.

### Fixed

- The language list in the phone menu opened past the left edge of the screen.
- In the student cabinet on a phone the language button covered the academy's name.

## [1.13.0] - 2026-12-21

Migration `0017_certificate_serial_number` runs by itself after the backup (a new column filled by the database; certificates already issued are numbered in the order of issue; safe to roll back). No new settings.

### Added

- Certificate template: a new optional field **"Tartib raqami (№ 00001)"** (serial number). Every new certificate gets the next number, counted over all courses. The random certificate number and the QR code stay: they are what the check page uses.

### Changed

- Certificate template: "O'z matningizni qo'shish" (add your own text) now puts a new box on an empty place of the certificate, ready to be typed into and dragged. Before, a text of the design had to be chosen for it.

## [1.12.0] - 2026-12-18

Migration `0016_module_test_linked_questions` runs by itself after the backup (a new table; module-test practices that drew random questions per student get that many fixed ones; safe to roll back). No new settings.

### Changed

- Module test: "random questions from the lesson tests" is now **"Avtomatik test yaratish"** (auto-create test). In a practice of the module test, type how many questions and press "Tanlab qo'shish": that many are picked at random from the module's lesson tests, once. They show in the question list with their lesson, are the same for every student, and can be taken out again. They are linked, not copied: an edit in the lesson shows in the test too.

## [1.11.0] - 2026-12-17

Migration `0015_exam_lesson_questions_random_pick` runs by itself after the backup (two new columns with defaults; existing exams keep their behaviour; safe to roll back). No new settings. **After the deploy:** on the GDP course's final exam page, tick "Dars testlari savollarini ham qo'shish" and press "Saqlash" (its own question list is empty).

### Added

- Final exam: "Dars testlari savollarini ham qo'shish" adds the test questions of the course's published lessons to the exam's pool. They are used where they are, not copied: an edit in a lesson shows in the exam too. The page shows how many there are.
- Final exam: "Savollarni tasodifiy tanlash" (pick at random) is now its own setting, apart from "Savollarni aralashtirish" (shuffle the order and the answer options). Existing exams keep what they did.

### Changed

- Course program: the "test at the end of the module" row now has worded buttons ("Test yaratish" / "Testni tahrirlash" and "Talabalar uchun yoqilgan") and says it is a separate test, not the lesson tests, so it no longer reads as a rule about lesson tests.

### Fixed

- Editing a final exam question failed (the page sent a request the server does not accept).
- The exam question list showed at most 100 questions.

## [1.10.0] - 2026-12-17

Migration `0014_module_test_random_pool` runs by itself after the backup (one new column with a default and a looser trigger; safe to roll back). No new settings. **After the deploy, an admin presses "Berilgan sertifikatlarni yangilash" once** (Admin → Certificates).

### Added

- A module test can take random questions from the module's lesson tests. For each question set the admin enters how many ("Dars testlaridan tasodifiy savollar soni", the editor shows how many are available); own questions can be added as well, or the test can be fully random. Every student gets their own questions, and a new set on every new try. Lesson tests do not change. A module test whose only questions came from lesson tests is switched off when none are left (lesson tests switched off, lessons unpublished or deleted).
- Admin → Certificates: "Berilgan sertifikatlarni yangilash" makes the PDF of every issued certificate again with the current template and background (after a confirmation; written to the audit log). Number, name, course title and issue date stay the same; the old PDF can be downloaded until the new one is ready. **After this release, click it once** so certificates issued earlier lose the signature and stamp.

### Changed

- Certificates no longer show the director's signature block: the default background (also the admin editor's preview background) has the "Direktor" label, signature line, signature, stamp and name painted out; frame, logo and title are unchanged. Templates with their own uploaded background keep that image.

## [1.9.0] - 2026-12-16

No migrations and no new settings.

### Added

- Lesson and module tests are shuffled for each student: question order and answer options (true/false keeps its order). The order stays the same on reload and changes on every new try. The final exam also shuffles answer options when "shuffle questions" is on.

### Fixed

- Deploy: old images are deleted after the new version is running, in the background, and before the download only when less than 8 GB is free. Deleting one image took up to 12 minutes on the server, so cleaning up first used the whole time limit. The production deploy may now take up to 60 minutes (was 30), because the worker image alone is about 3 GB.

## [1.8.1] - 2026-12-15

Contains everything in 1.8.0, which never reached the server.

### Fixed

- Deploy: the server ran out of disk while downloading the 1.8.0 images, because the images of every earlier release were kept. A deploy now first deletes this app's images except the running version (kept for a quick rollback) and the new one, and writes the free disk space to the log. An older version can still be rolled back to; it is downloaded again.

## [1.8.0] - 2026-12-15

### Added

- "Report a problem" (support tickets). Students send a report from the button in the cabinet's top bar or the footer: a bug (what they did, what they expected, what happened, up to 3 screenshots), a mistake in a lesson or question, course access, password / signing in, or something else. The page they were on, the browser, the screen size and the course / lesson are attached by themselves. "Murojaatlarim" lists the reports with their status and the admin's answers; the student can answer back until a report is closed, and is notified of every answer.
- Signed out: "Kira olmayapsizmi? Administratorga yozing" on the sign-in page sends a login + phone / Telegram to the admins. The answer is the same whether or not the login exists, and the requests are limited per login and per address.
- Admin "Murojaatlar" page with the number of new reports in the menu: filters (status, type, priority, assignee, search), the report with its screenshots and technical details, answer, status, priority and assignee. Status changes go to the audit log. For a password request the matching account is shown with a "Yangi parol berish" button.

### Removed

- Password reset by SMS. It never worked (no SMS account was set up). A student who forgot the password writes to an admin from the sign-in page, and the admin gives a new one. Old `/forgot-password` links open that request page. The `ESKIZ_*` settings are no longer read.

### Fixed

- Notifications show in the chosen language. The certificate notification showed the raw word "certificateIssued"; it now says "Certificate issued" and names the course. Course access notifications are no longer always in Uzbek.
- The admin exam page says clearly when a course has no final exam yet. Before, it showed suggested settings with "exam active" ticked, so an unsaved exam looked set up.

### Deploy

- Migration `0013_support_tickets` (three new tables and enums only; rolling back is safe). No new env. Screenshots are stored privately under `support/` (never in the public `uploads/`).

## [1.7.0] - 2026-12-14

### Added

- Certificate templates from a PDF now have a form: the platform finds the texts of the PDF, and each field (name, course, dates, hours, number, QR code) is connected by clicking its text. The sample text disappears from the design and the field takes over its place, size, colour, alignment and the closest font. Matches are suggested in Uzbek, Russian and English.
- Own texts on a certificate template, such as the director's name or a city: typed once, printed on every certificate of the template.
- Every certificate field has a box. A long name or course name goes to a second line, then gets smaller, and never covers other text. The editor has a "long text" check and warns when text gets too small or covers something.
- Nine certificate fonts, including handwriting ones.

### Changed

- A certificate template can't be saved while the name, the number or the QR code has no place; the page says which one is missing. Templates made before keep printing exactly as they did.

## [1.6.0] - 2026-12-14

### Added

- Lesson videos have a quality menu (360p, 480p, 720p, 1080p, up to the quality of the uploaded file) and a speed menu (0.5× to 2×). The player remembers both. A video played faster also fills the lesson's minimum watch time faster (at 2×, twice as fast). The smaller copies are made in the background after an upload; for older videos, after they are first opened.
- Certificate templates from a ready design: upload a PDF (or JPG, PNG), drag the name, course, dates, certificate number and QR code into place, and the platform fills them in. The number and the QR code are different on every certificate. HTML templates still work.
- The courses that use a certificate template can be ticked on the template page. The template list shows how many courses use each one.

### Fixed

- Changes to an existing certificate template are saved again.

## [1.5.1] - 2026-12-13

### Fixed

- Admin exam page: it shows the saved settings again instead of the defaults, and questions can be added right after a new exam is saved.

## [1.5.0] - 2026-12-13

### Added

- A test can be put at the end of a module. Students finish it to open the next module, and it counts towards the course progress and the final exam.
- Course program: publish a lesson, or all lessons of a module, with a checkbox, without opening the lesson.
- A test has 3 tries. A student who fails all 3 must watch the lesson again (for a module test: the lessons of the module) and then gets 3 new tries. Tests with a pass score of 0 % accept any submission, so they are not limited.
- After a failed try students see which questions were wrong. The correct answers and explanations appear once they pass or run out of tries.
- Minimum watch time: a lesson counts as watched after 75 % of its length (23 of 30 minutes). The lesson page shows the time left, and the test opens after it. Lessons without a length have no minimum.

### Changed

- Tests are optional: a lesson can be published without one and is then completed by viewing it. Tests can be switched on and off; existing ones stay on.
- A test can have any number of practices and questions instead of exactly 4 × 6. New tests start with a pass score of 70 %.
- A course can be published while some of its lessons are drafts. Students see only published lessons.
- Lessons added to a published course do not lock anything a student has already opened or finished.
- Deleting the last question of a live test switches the test off instead of unpublishing the lesson.

## [1.4.0] - 2026-12-13

### Added

- Courses have a language (Uzbek, Russian or English), shown on cards and course pages, with a filter in the catalog and in the admin list. Existing courses are marked Uzbek.
- Course program: see, preview, replace, edit, add and delete a lesson's files without opening the lesson, and delete a lesson from the list.
- Course program: tick several lessons and delete, move, publish or unpublish them together.

### Changed

- The platform carries the academy's full name, SINO TA'LIM VA TIBBIYOT AKADEMIYASI, with a larger emblem in every panel, on the sign-in page and on the home page.
- Cards that open something lift on hover and press on tap, and the whole card is clickable; cards that open nothing no longer react. Everything clickable shows the hand cursor.
- Deleting a lesson says how many materials and students' results are lost with it.

### Fixed

- Deleting or replacing a video or file also removes it from the server's disk (unless another lesson uses it).

## [1.3.0] - 2026-12-13

### Added

- Students see the public courses they do not have yet on their home page, with module and lesson counts and a "send request" button.
- Courses are public or private. A private course is visible only to students an admin gave access to, and cannot be requested.
- PDF, Word, PowerPoint, Excel and text files open inside the lesson page, with page buttons, zoom and full screen.

## [1.2.0] - 2026-12-13

### Added

- Course program: PDF, PowerPoint, Word, Excel, ZIP, text files and images dropped on a module become lessons, like videos.

### Changed

- Course program: upload progress is shown inside the module the files were added to, not at the top of the page.

### Fixed

- Admin: uploading a course cover, teacher photo, certificate background, question image or lesson file no longer fails with "invalid data".

## [1.1.0] - 2026-12-12

### Added

- Course form: the intro video can be uploaded from the computer (MP4/WebM, up to 2 GB), not only linked.
- Course program on one page: add modules and lessons by typing a name and pressing Enter, drop several videos on a module to turn each into a lesson, rename lessons in place, and drag lessons between modules (or use "Move to…"). New lessons come with their 4 practices.

### Fixed

- Admin forms: fields next to a field with a hint stay aligned (course title and URL name).

## [1.0.2] - 2026-12-11

### Fixed

- Deploy: a server's first deploy no longer fails on the missing pre-deploy backup.

## [1.0.1] - 2026-12-11

### Added

- Deploy: an optional `*_DOMAIN` variable overrides the site address.

## [1.0.0] - 2026-12-11

First production release (Sino Education, https://sino-mededu.uz).

### Added

- Public site: landing, course catalog with search and filters, directions, course pages with "request access", teachers, FAQ, public certificate check at `/verify/{certificateId}`. UI in Uzbek (default), Russian and English.
- Student cabinet: dashboard, my courses, lessons (private videos streamed only to enrolled students), 4 practices × 6 questions per lesson (multiple choice, true/false, matching, fill in the blank, image-based), final exam with server-side grading, results, PDF certificates with QR verify link, access requests, notifications, profile.
- Admin panel: dashboard, courses, modules, lessons, practices and questions with 4×6 counters, exams, certificate templates, students (create, grant/revoke course access, reset password), access requests (approve/reject with reason), reports, settings, audit log, own profile for staff.
- Accounts are created only by an admin (no public sign-up). Only login and password are required; the student fills in their own name and phone on first sign-in, and cannot start the exam without a name.
- Course access only by admin grant or an approved access request (no payments).
- Error logging: daily-rotated log files on the server for web, api and worker (`/opt/onlinedars/logs`), optional Sentry, error pages with an error code.
- CI on every push and pull request: lint, typecheck, unit tests, API e2e against Postgres 16 + Redis 7, migration and drift check, build, Docker image build check, Playwright smoke and acceptance tests, dependency audit.
- Deploy pipeline: images for web, api and worker pushed to GHCR; staging deploy on merge to `main`; production deploy on `v*` tags with manual approval; pre-deploy backup, health check and automatic rollback; manual redeploy of any tag.
- Production Docker images (multi-stage, non-root) and a Docker Compose stack with Caddy (HTTPS), Postgres and Redis on an internal network; uploads and videos on a local volume.
- Server hardening, deploy, rollback and backup scripts; restore guide; k6 load tests.
- Dependabot, pull request template and CODEOWNERS.
