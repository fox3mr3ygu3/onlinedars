# OnlineDars — presentation scenario (~20 min)

All demo accounts use the password `Parol12345!` (local demo data only).

## Before the presentation (10 min earlier)

1. Start **Docker Desktop** and wait until it says "running".
2. In `D:\dev`: `pnpm docker:up` (Postgres + Redis start; the MinIO error can be ignored).
3. Start the API, the web app and the worker: `pnpm dev` starts all three (or Claude Code preview "api" + "web" and `pnpm --filter @onlinedars/api dev:worker`). The worker makes certificate PDFs.
4. Open http://localhost:3000 and wait until the first pages have compiled (dev mode is slow on the first open of each page; click through every page in this list once).
5. Open **two windows**: a normal one (admin) and an **incognito** one (student/guest).
6. Set the language to **O'zbek** (switcher in the header) unless the audience wants RU/EN.
7. Don't practise the exam with `talaba07`: each attempt uses one of their 3 attempts. Backups that are also exam-ready: `talaba09`, `talaba13`, `talaba14`, `talaba24`.

## 1. Guest: the public site (3 min) — incognito window

| Step | Show                                                        | Say                                                                          |
| ---- | ----------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1.1  | Home page `/`                                               | Platform for courses with interactive practice and a verifiable certificate. |
| 1.2  | Language switcher → RU → EN → back to UZ                    | Three UI languages.                                                          |
| 1.3  | **Kurslar** `/courses`: type in search, filter by direction | Catalog with search and filters. No prices: access is granted by the admin.  |
| 1.4  | Open **Veb-dasturlash asoslari**                            | Course page: facts, teacher, program by module, certificate sample.          |
| 1.5  | Click a **free preview** lesson                             | Guests can see a sample lesson; practices stay hidden.                       |
| 1.6  | **Yo'nalishlar**, **O'qituvchilar**, **Savol-javob**        | Supporting pages, all managed from the admin panel.                          |
| 1.7  | `/register`                                                 | Redirects to login: no public sign-up, only an admin creates accounts.       |

## 2. Admin creates a student (2 min) — normal window

| Step | Show                                                                                                                               | Say                                                                  |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 2.1  | Log in `admin@onlinedars.uz` → **Dashboard**                                                                                       | Students, active courses, pass rate, certificates, pending requests. |
| 2.2  | **Talabalar** → **Talaba qo'shish**: full name, login (e.g. `demo.talaba@test.uz`), password `Parol12345!`, **no course** → create | The admin chooses the login and first password.                      |

## 3. Student requests a course, admin decides (3 min)

| Step | Window    | Show                                                                                                                                      |
| ---- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 3.1  | Incognito | Log in as the new student → empty cabinet.                                                                                                |
| 3.2  | Incognito | Catalog → **Veb-dasturlash asoslari** → **Kirish so'rash** → request is "pending" in **Kirish so'rovlari**.                               |
| 3.3  | Admin     | **Kirish so'rovlari** → the request → **Tasdiqlash** (approve). Mention: rejecting needs a reason the student sees (example: `talaba04`). |
| 3.4  | Incognito | Refresh: bell shows a notification, course is in **Mening kurslarim**.                                                                    |
| 3.5  | Admin     | **Audit jurnali**: approval is logged with who/when.                                                                                      |

## 4. Learning (5 min) — incognito, new student

| Step | Show                                                                                                                      | Say                                                                                                                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4.1  | Course → first lesson                                                                                                     | Lesson materials (text, video, files). Next lessons are locked until this one is done (per-course setting).                                                                                         |
| 4.2  | **Material ko'rildi**                                                                                                     | The lesson counts as watched after 75% of its length (the page shows the time left); then its test opens. Use a short lesson, or one already viewed.                                                |
| 4.3  | Practice 1: answer the questions, show the different types (single/multi choice, true/false, matching, fill blank, image) | A test of any size, after a lesson or at the end of a module; 3 tries, then the lesson must be watched again. Grading happens on the server; correct answers never reach the browser before submit. |
| 4.4  | Submit → result with explanations, **retry**                                                                              | Instant feedback.                                                                                                                                                                                   |
| 4.5  | Back to the course page → progress bar moved                                                                              | Progress per lesson, module and course.                                                                                                                                                             |

## 5. Exam and certificate (4 min)

| Step | Show                                                                                     | Say                                                                                                                     |
| ---- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 5.1  | Incognito: log out, log in `talaba07@demo.onlinedars.uz` → **Git va GitHub** → exam card | Exam opens only after all lessons are complete. 8 questions, 20 min, pass 60 %, 3 attempts; one failed attempt already. |
| 5.2  | Start the exam: timer, answer, **Imtihonni topshirish**                                  | Timed, autosaved, graded on the server.                                                                                 |
| 5.3  | Result → **Sertifikatlar** → **PDF yuklab olish**                                        | Passing issues a certificate automatically, with a unique ID. The PDF is ready a few seconds after passing.             |
| 5.4  | Click **Tekshirish sahifasi** (`/verify/OD-…`)                                           | Anyone (an employer) can check the certificate publicly.                                                                |

If the exam answers are not known, use `talaba03` (already certified) for 5.3–5.4 instead.

## 6. Admin: content and control (3 min) — admin window

| Step | Show                                                  | Say                                                                                                       |
| ---- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 6.1  | **Kurslar** → a course → modules → lesson → practices | Course → Module → Lesson → Practice → Question; a checkbox publishes a lesson; question counter per test. |
| 6.2  | A test without questions → its switch is disabled     | Tests are optional; the admin decides how many questions they have.                                       |
| 6.3  | Lesson material: **video upload**                     | Uploaded videos are private: only students with access can stream them.                                   |
| 6.4  | **Imtihonlar**: question count, time, pass score      | Configured per course.                                                                                    |
| 6.5  | **Talabalar** → a student → grant / revoke course     | Direct access control, all logged.                                                                        |
| 6.6  | **Hisobotlar**, **Sozlamalar**, **Audit jurnali**     | Reports, platform settings, full audit trail.                                                             |
| 6.7  | (optional) log in `content@onlinedars.uz`             | Content manager sees content only, no requests/students/settings.                                         |

## Things to avoid on stage

- **"Parolni unutdingizmi?"**: no SMS provider yet, the code is not delivered.
- The first rows of **Audit jurnali** show "Tizim" (system) as the actor: left over from automated test runs on this database.
- Don't click away during login; wait until the cabinet opens.
