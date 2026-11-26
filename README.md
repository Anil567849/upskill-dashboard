# Upskill — Coach Dashboard

An internal learning dashboard. Coaches get a fast view of which learners are **on track** and which are **at risk**. Learners set goals (target skills) and take courses that have prerequisites.

> 🚧 Work in progress — this README is updated as each phase lands. Tracker: [`docs/plan.md`](docs/plan.md)

## Status
- [x] Setup — Next.js + Neon + Drizzle
- [x] Schema — normalized, multi-center ready
- [x] Seed — from the provided JSON
- [x] Must-build features — student picker, my courses, recommend next, enroll
- [x] Rule tests — 24 unit tests
- [ ] Add-ons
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
npm run db:migrate          # create tables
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
- **Student picker** — every learner in the coach's center as a card with their status, **at-risk learners first**. Defaults to the first one
- **Student summary** — goals (✓ when earned), earned skills, active days in the last 7
- **Courses** — percent complete with progress bar, lessons done, last active, and an **On track / At risk / Completed** badge. At-risk courses are listed first
- **Recommended next** — one course and a one-line reason, built from prerequisites + goals (see ranking below)
- **Enroll** — one click from the recommendation; the server re-checks every rule, then the page refreshes so courses and the next recommendation update immediately
- **States** — loading skeletons, empty states (no goals, no courses, nothing to recommend, no students, student not in center), error boxes with *Try again*
- **Mobile** — single column on phones, picker scrolls sideways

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
| `src/lib/queries.ts` | DB reads, scoped to the coach's center |
| `src/app/actions.ts` | `enrollAction` server action |
| `src/app/page.tsx` | page, Suspense + error boundaries |
| `src/components/` | picker, dashboard, enroll button, skeletons |

### Tests
`npm test` runs 24 unit tests on `src/lib/rules.ts`, with a fixed "now" so they never flake. They cover:
- **Skill earned:** 79% no, 80% yes
- **At-risk:** exactly 3 days = on-track, 3 days + 1ms = at-risk; completed is never at-risk; no activity falls back to enrolled date
- **Active days:** distinct days not events; day 6 in, day 7 out; IST day boundary; future events ignored
- **Eligibility:** no prereqs; prereq at 83% blocks (skill earned ≠ complete); partial prereqs block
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
- **Per center:** `centers`, `coaches`, `center_memberships`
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
- **Course catalog / browse page** — out of scope by the brief
- **Auth / login** — a student picker is enough for the job
- **Full multi-tenant UI** — schema + note above only
- **Lessons table** — the seed only has lesson counts; we don't fake per-lesson data

---

## How Claude was used
- Turning the brief into a phased plan (`docs/plan.md`)
- Drafting the normalized schema and DB design doc, reviewed and approved by me
- Scaffolding the project, Drizzle schema, migration and seed script
- Spotting seed-data issues (old dates → everyone at-risk; a seed enrollment that breaks the eligibility rule)
- Building the dashboard UI, rules module, queries and enroll action (from the Next.js 16 docs bundled in `node_modules`)
- Drafting this README
