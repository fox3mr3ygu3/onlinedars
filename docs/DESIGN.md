# Design guide (Sino ta'lim va tibbiyot akademiyasi)

The visual rules for all three panels (public site, student cabinet, admin panel). Introduced
2026-12-10; ideas taken from the GlobalGo landing mock-up the user shared. Colours come from the
academy logo (navy, azure, gold; switched 2026-12-10). Follow this when adding or changing UI. Decision log: `docs/DECISIONS.md`.

## Principles

- **Readability first.** Educational content: calm colours, generous spacing, no heavy gradients
  behind text, motion only as a small hint.
- **No people or animals in the UI.** Decoration is made of shapes, icons and UI elements
  (see `HeroVisual`, the course cover illustration, the certificate preview). Teachers are shown
  as coloured initials (`TeacherAvatar` with `photoUrl={null}`) on the course and teachers pages.
  User-uploaded content (course covers, a student's own avatar, lesson videos) is shown as is.
- **State must be obvious.** Access, progress and lesson states use colour + icon + text,
  never colour alone.
- **All UI text via i18n** (`apps/web/messages/{uz,ru,en}.json`); decorative sample texts too.

## Tokens (`apps/web/src/app/globals.css`)

| Token                             | Value                                                         | Use                                                                    |
| --------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `--primary`                       | `oklch(0.44 0.15 260)` royal navy (≈ `#1f4c9e`)               | buttons, links, active nav, accents                                    |
| `--brand-sky` → `brand-sky`       | `oklch(0.72 0.13 230)` logo azure                             | second colour: progress gradients, illustrations                       |
| `--brand-gold` → `brand-gold`     | `oklch(0.82 0.13 85)` logo gold, text `brand-gold-foreground` | small highlights only: certificate badge, footer headings and top line |
| `--brand-navy` → `bg-brand-navy`  | `oklch(0.25 0.08 262)` logo centre navy                       | footer, end of dark CTA gradients                                      |
| `--tint` → `bg-tint`              | very light azure                                              | page/section backgrounds, stat tiles, row hover                        |
| `--border`, `--muted`, `--accent` | slightly blue-tinted greys                                    | —                                                                      |
| `--radius`                        | `0.875rem`                                                    | `rounded-xl` = 18px                                                    |
| `shadow-soft`                     | blue-tinted soft shadow                                       | every card at rest                                                     |
| `shadow-lift`                     | stronger blue shadow                                          | hovered cards, side cards, dialogs, hero cards                         |
| `--font-sans`                     | Plus Jakarta Sans (`next/font/google`, latin + latin-ext)     | everything                                                             |
| `text-xs` / `text-sm`             | 13px / 15px (Tailwind default 12 / 14)                        | small text is one step larger                                          |

Status colours (Tailwind palette): success `emerald`, waiting `amber`, error `red`/`destructive`,
info `primary`.

## Shapes and components

- **Cards:** `bg-card shadow-soft rounded-2xl border` (big feature cards `rounded-3xl`).
- **Clickable or not:** a card that opens something gets `card-link` (`globals.css`): hand cursor,
  lift + `shadow-lift` + blue border on hover, a slight press on tap, no movement with
  `prefers-reduced-motion`. The whole card is the target: the title link stretches over it
  (`after:absolute after:inset-0` on the link, `relative` on the card) and other buttons get
  `relative z-10`. Add an arrow/chevron, since phones have no hover. A card that opens nothing
  (stats, home steps, forms) has **no hover effect**.
- **Hand cursor:** set once in `globals.css` for enabled buttons, selects, checkboxes, summaries;
  don't repeat `cursor-pointer`.
- **Buttons** (`components/ui/button.tsx`): `rounded-xl`, `font-semibold`; heights sm 36 / default
  40 / lg 48 px. Primary has `shadow-soft`.
- **Inputs / selects / textareas:** `h-11 rounded-xl`, 16px text (no zoom on iOS).
- **Icon tiles:** `bg-primary/10 text-primary rounded-xl|2xl` square with a lucide icon.
- **Pills / chips:** `rounded-full px-3 py-1 text-xs|sm font-semibold`.
- **Progress bar:** `ProgressBar` (`features/cabinet/ui.tsx`), gradient `brand-sky → primary`.
- **Page header** (public): `PageHeader` in `features/catalog/page-section.tsx` — tinted band with
  a soft blurred circle, `text-3xl sm:text-5xl font-extrabold` title.
- **Accordions:** native `<details data-animate>`; the first child `<div>` fades in
  (respects `prefers-reduced-motion`).
- **Tables (admin):** `DataTable` in `features/admin/common/ui.tsx` — tinted header with small
  uppercase labels, row hover.
- **Brand mark:** `Brand` (`components/layout/brand.tsx`) = round emblem + the academy's full name,
  "SINO" large and "TA'LIM VA TIBBIYOT AKADEMIYASI" below it; the same in every language. Sizes:
  `sm` (panel bars, 48px), `md` (public header, footer, 60px), `lg stacked` (sign-in, 112px). The
  emblem is also the centre of the home page hero. On phones the panel bars show "SINO" only (the
  rest stays for screen readers). The public nav collapses to the burger menu below `lg`.

## Account controls (all panels)

`components/layout/account-bar.tsx` — always in this order, at the right end of the top bar:

1. **Profile menu** (avatar + first name + chevron; staff also see their role) — leftmost. Clicking
   it opens a dropdown with **Mening profilim** (profile link) and **Chiqish** (logout, red).
   Closes on Escape, outside click or navigation; arrow keys move between items.
2. extras (cabinet: notifications bell)
3. **Panel link** — "Kabinet" for students, "Boshqaruv paneli" for staff. In the admin and
   cabinet top bars it is not on the bar but inside the profile menu, above the profile item (`panelPosition="menu"`).

Used by the public header, the cabinet top bar and the admin top bar (shown on every screen size).
On narrow screens (`compact`) the texts collapse to icons.

## Course page (`/courses/[slug]`)

- **Header** (`features/course/course-hero.tsx`): breadcrumb, title, fact chips (level, modules,
  lessons, total time), instructor, cover or drawn illustration; for an enrolled student a progress
  card with "O'qishni davom ettirish".
- **Program** (`course-program.tsx`): module cards with lesson count + time; per lesson the
  material types (Video / Matn / Rasm / Fayl, from the public outline's `materialTypes`) and
  "Test" when the lesson has one; a test at the end of a module is the last row of its card. Enrolled students also see a bar per module and lesson states:
  `completed` (green), `current` (blue, = `nextLessonId`), `locked` (grey + lock); open lessons
  link to the cabinet lesson. Data: the student's own `/me/courses/:id` (server decides locks).
- **Side card** (`course-access-card.tsx`): coloured access banner (needs approval / pending /
  approved / rejected + reason), stats, instructor, "includes", drawn certificate sample.

## Inner screens (cabinet + admin editors)

Shared helpers in `features/cabinet/ui.tsx`:

- `BackLink` — round arrow button + text above every inner cabinet screen.
- `Pill` — status/fact chip (`neutral | primary | success | warning | danger`) with an icon.
- `IconTile` — `bg-primary/10` square icon (sm 36 / md 44 / lg 56 px), tones for success/warning/muted.
- `ScoreCard` — graded result (practice and exam): percentage ring, verdict, actions; emerald
  when passed, amber when not.

Patterns: screen header = `rounded-3xl` card with a soft blurred circle and an `extrabold` title;
modules, practices and admin list items show their number in a tile; lesson rows use a round
status icon (completed / in progress / not started / locked) + status text; answer options are
`rounded-xl border-2` cards (selected = primary, review = emerald / red + check / cross icon);
explanations sit in a `bg-tint` box with a bulb icon; the exam timer bar is a sticky card under the
top bar and pulses red in the last minute (`motion-reduce` off).

## Checklist for new UI

- [ ] Texts in `uz.json`, `ru.json` and `en.json`; no hard-coded strings; layout still fits the longer Russian labels.
- [ ] Cards, buttons and inputs use the shapes above; no new colours outside the tokens.
- [ ] No photos or drawings of people or animals.
- [ ] Works from 320 px wide (checked by `e2e/acceptance/mobile-panels.spec.ts`; add new pages there);
      no sideways page scroll; touch targets ≥ 40 px (`pointer-coarse:`), text fields 16 px on touch.
- [ ] Admin tables use `TableWrap`: below 768 px each row becomes a card. Use `grid grid-cols-1`, not a
      bare `grid`, around long text. Anything done by dragging also has buttons.
- [ ] States use icon + text, not colour alone; motion has a `motion-reduce` fallback.
