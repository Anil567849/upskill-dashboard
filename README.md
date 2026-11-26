# Upskill — Coach Dashboard

An internal learning dashboard. Coaches get a fast view of which learners are **on track** and which are **at risk**. Learners set goals (target skills) and take courses that have prerequisites.

> 🚧 Work in progress — this README is updated as each phase lands. Tracker: [`docs/plan.md`](docs/plan.md)

## Status
- [x] Setup — Next.js + Neon + Drizzle
- [x] Schema — normalized, multi-center ready
- [x] Seed — from the provided JSON
- [x] Must-build features — student picker, my courses, recommend next, enroll
- [x] Rule tests — 36 unit tests
- [x] App layout — sidebar, home stats, students table with search + filter, courses overview
- [x] Add-on 1 — bulk in-app notifications (at-risk nudge + recommended course)
- [ ] Add-ons 2–3
- [ ] Deploy

---

## Tech Stack
- **Next.js 16 (App Router, TypeScript)** — UI and API in one repo; server components keep data fetching simple; one-click deploy on Vercel
- **Neon (Postgres)** — serverless Postgres with a free tier; a relational DB fits the normalized model
- **Drizzle ORM** — typed schema in code + plain SQL migrations that are easy to review
- **Tailwind CSS** — fast, mobile-first styling

---

## Run locally
```bash
npm install
cp .env.example .env        # paste your Neon DATABASE_URL
npm run db:migrate          # create tables (2 migrations)
npm run db:seed             # load /json (safe to re-run, resets data)
npm run dev                 # http://localhost:3000
```

| Script | What it does |
|---|---|
| `db:generate` | create a new migration from `src/db/schema.ts` |
| `db:migrate` | apply migrations to the DB |
| `db:seed` | wipe and reload seed data from `/json` |
| `db:studio` | open Drizzle Studio to browse data |
| `test` | run the rule tests (Vitest) |

---

## Features
App layout: a **sidebar** (Home · Students · Courses · Notifications) that turns into a top bar on phones.

| Page | What the coach sees |
|---|---|
| **Home** `/` | Center name + tiles: total students (and how many were active this week), **at risk**, on track, total courses. Each tile links to the matching list |
| **Students** `/students` | **Search** by name + **filter tabs** All / At risk / On track (with counts). Table: status, courses (active · done), avg progress, active days (7d), last active. **At-risk first**. Search and filter live in the URL, so a view can be shared |
| **Student** `/students/[code]` | Goals (✓ when earned), earned skills, active days, each course with % / status / last active, **Recommended next** + **Enroll**, and the in-app **Messages** this learner received (read / unread) |
| **Notifications** `/notifications` | Add-on 1, see below |
| **Courses** `/courses` | Per course: prerequisites, skills, enrolled, done, avg progress, **at-risk count**. Deliberately *not* a catalog, so there's no browsing or enrolling here |

- **Enroll:** one click from the recommendation. The server re-checks every rule, then the page refreshes so courses and the next recommendation update right away
- **States:** loading skeletons on every page, empty states (no goals, no courses, nothing to recommend, no students, no search matches, student not in center), error boxes with *Try again*
- **Mobile:** single column; tables drop secondary columns on small screens

### Add-on 1: Bulk in-app notifications
**Why:** the dashboard tells a coach *who* is at risk; this lets them *act* on it in one click instead of messaging people one by one.

- **In-app, by student id:** every learner uses the Upskill app, so a message is a row in their inbox. No email or phone needed, and nobody is unreachable
- **Two message types, both bulk:**
  - **At-risk nudge:** every at-risk learner gets a personal reminder naming the course they stalled on, the days idle and their progress. *"Hi Rohan, it's been 7 days since you opened Building Dashboards. You're 25% in…"*
  - **Recommended course:** every learner gets their next course and the same reason the dashboard shows, in case they missed the card
- **Built to scale:** each type is one compact card showing only the count, **View all learners** and **Send**. *View all* opens a **right-side drawer** with **search** and **pagination (10 per page)** listing every learner and their personalised message. Drawer, search and page are kept in the URL (`?panel=&q=&page=`), so the server renders only the visible page
- **Preview before send:** the drawer shows exactly who gets what, and who is skipped
- **24h cooldown** per learner per type, so double clicks or repeat visits don't spam. Cooled-down learners show as skipped
- **Server is the source of truth:** the send action rebuilds the recipient list itself, so preview and send can't disagree and the client can't add recipients
- **Sent history** with **Read / Unread** (`read_at`, set by the learner app when opened), plus a Messages card on each student page

### Recommendation ranking
Only courses the learner is **not enrolled in** and is **eligible for** (all prerequisites 100%) are considered. Highest first:
1. Teaches a goal skill the learner hasn't earned yet
2. Is a stepping stone — a prerequisite on the path to a course that teaches a goal
3. Unlocks more courses
4. Teaches more new skills
5. Course code (stable tie-break)

The reason text says which rule won, e.g. *"Teaches your goal React. You've completed JavaScript Essentials."*

### Where the code lives
| Path | What |
|---|---|
| `src/lib/rules.ts` | every business rule as a pure function (`now` passed in) |
| `src/lib/queries.ts` | DB reads, scoped to the coach's center; one cached snapshot per request feeds the overview pages |
| `src/app/actions.ts` | `enrollAction`, `sendNotificationsAction` server actions |
| `src/lib/notifications.ts` | notification rules as pure functions: messages, cooldown planning |
| `src/app/` | pages: `page.tsx` (home), `students/`, `students/[code]/`, `courses/` |
| `src/components/` | sidebar, drawer, student dashboard, search input, enroll/send buttons, skeletons, error boundary |
| `src/lib/paginate.ts` | page slicing + `?page=` parsing |

### Tests
`npm test` runs 36 unit tests (24 on `src/lib/rules.ts`, 7 on `src/lib/notifications.ts`, 5 on `src/lib/paginate.ts`), with a fixed "now" so they never flake. They cover:
- **Skill earned:** 79% no, 80% yes
- **At-risk:** exactly 3 days = on-track, 3 days + 1ms = at-risk; completed is never at-risk; no activity falls back to enrolled date
- **Active days:** distinct days not events; day 6 in, day 7 out; IST day boundary; future events ignored
- **Eligibility:** no prereqs; prereq at 83% blocks (skill earned ≠ complete); partial prereqs block
- **Notifications:** cooldown at 24h − 1ms vs exactly 24h; message wording
- **Pagination:** 10 per page, remainder page, out-of-range clamped, empty list, bad `?page=`
- **Recommend:** goal match wins; locked goal course never shown; stepping stone; enrolled excluded; earned goals ignored; seed fallback; no goals; nothing eligible → empty

Checked the tests bite: changing 80% → 79% or `>` → `>=` on the 3-day rule makes them fail.

---

## Data Model
Full detail: [`docs/db-design.md`](docs/db-design.md) · Schema code: [`src/db/schema.ts`](src/db/schema.ts) · SQL: [`drizzle/0000_init.sql`](drizzle/0000_init.sql)

**Principle:** store facts once, derive everything else. Percent complete, earned skills, at-risk, eligibility and recommendations are computed in queries, never stored, so they can't go stale. JSON is only the seed input.

```mermaid
erDiagram
  centers ||--o{ coaches : employs
  centers ||--o{ center_memberships : has
  students ||--o{ center_memberships : "belongs to (history)"
  students ||--o{ student_goals : sets
  skills ||--o{ student_goals : "is target of"
  courses ||--o{ course_skills : teaches
  skills ||--o{ course_skills : "taught by"
  courses ||--o{ course_prerequisites : requires
  courses ||--o{ course_prerequisites : "is prerequisite of"
  students ||--o{ enrollments : takes
  courses ||--o{ enrollments : "taken in"
  enrollments ||--o{ activity_events : logs
  students ||--o{ notifications : receives
  coaches ||--o{ notifications : sends
  courses |o--o{ notifications : "is about"
```

### Tables, keys, relationships
| Table | Key | Relationships / constraints |
|---|---|---|
| `skills` | `id`, unique `slug` | — |
| `courses` | `id`, unique `code` | `total_lessons > 0` |
| `course_skills` | PK (`course_id`, `skill_id`) | course ↔ skill, many-to-many |
| `course_prerequisites` | PK (`course_id`, `prerequisite_course_id`) | course ↔ course self many-to-many; CHECK no self-loop |
| `centers` | `id`, unique `slug` | — |
| `coaches` | `id`, unique `email` | FK `center_id` → one center per coach |
| `students` | `id`, unique `code` | global identity, not tied to a center |
| `center_memberships` | `id` | FK student, FK center; `ended_at null` = current; **partial unique index** → one current center per student |
| `student_goals` | PK (`student_id`, `skill_id`) | goals are target skills |
| `enrollments` | `id`, unique (`student_id`, `course_id`) | FK student, FK course; `completed_lessons >= 0` |
| `activity_events` | `id` | FK enrollment (cascade); index (`enrollment_id`, `occurred_at`) |
| `notifications` | `id` | a learner's in-app inbox. FK student (cascade), FK coach (sender), FK course (nullable, set null); enum `type`; `read_at` null = unread, CHECK read after sent; index (`student_id`, `type`, `created_at`) for the cooldown check and the inbox |

### Rules → data
- **Percent complete** = `completed_lessons / total_lessons`
- **Skill earned** = an enrollment ≥ **80%** in a course that teaches the skill
- **Course complete** = 100%; used for prerequisites
- **Learner status** = at-risk if any unfinished course is at-risk
- **Days** are counted in the org's time zone (Asia/Kolkata) so "active days" doesn't shift with the server's time zone
- **Eligible** = all prerequisites of the course are complete for the student
- **At-risk** = not complete AND last activity > **3 days** ago (falls back to `enrolled_at` with no activity)
- **Active days (7d)** = distinct days with an activity event in the last 7 days

---

## Multi-center
Today there is one org; the schema already supports several centers.

- **Shared across centers:** `skills`, `courses`, `course_skills`, `course_prerequisites`, `students` (identity)
- **Per center:** `centers`, `coaches`, `center_memberships`; `notifications` are scoped through the sending coach's center
- **Follows the learner:** `student_goals`, `enrollments`, `activity_events`
- **Coach sees only their center:** coach → `center_id` → students with a *current* membership in that center
- **Learner moves:** close the current membership (`ended_at = now()`), insert a new one. Progress and enrollments move with them, and the history is kept
- **Later:** `center_courses` if a center needs to offer only part of the catalog

---

## Seed data
- Loaded from `/json` (3 students, 6 courses) — catalog kept small, nothing invented
- Added: 1 center ("Main Center") + 1 demo coach, needed for the multi-center model
- **Date shift:** the JSON dates end on 2026-10-05, so as-is everyone would be at-risk. The seed shifts all dates forward by **whole days** so the latest activity lands today; gaps and calendar days stay the same. Re-run `npm run db:seed` before a demo
- **Note on the seed:** each learner is already enrolled in every course that teaches their goals, so today the recommendation falls back to "unlocks the most / adds the most new skills". The goal-based ranking kicks in as soon as a goal isn't covered
- Existing seed enrollments are kept as-is; eligibility is enforced on **new** enrollments

---

## What we chose not to build
- **Course catalog / browse page** — out of scope by the brief. The Courses page shows how learners are doing per course, not a list to shop from
- **Auth / login** — a student picker is enough for the job
- **Full multi-tenant UI** — schema + note above only
- **Lessons table** — the seed only has lesson counts; we don't fake per-lesson data
- **Email / SMS / push** — learners are in the app, so in-app is enough; no contact data to collect or keep
- **Learner-side inbox UI** — the table and `read_at` are ready for it; this app is the coach's side
- **Per-student messaging / message editor** — bulk with fixed, personal templates keeps it fast and consistent

---

## How Claude was used
- Turning the brief into a phased plan (`docs/plan.md`)
- Drafting the normalized schema and DB design doc, reviewed and approved by me
- Scaffolding the project, Drizzle schema, migration and seed script
- Spotting seed-data issues (old dates → everyone at-risk; a seed enrollment that breaks the eligibility rule)
- Building the dashboard UI, rules module, queries and enroll action (from the Next.js 16 docs bundled in `node_modules`)
- Drafting this README
