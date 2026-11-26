# Upskill — Coach Dashboard

An internal learning dashboard. Coaches get a fast view of which learners are **on track** and which are **at risk**. Learners set goals (target skills) and take courses that have prerequisites.

> 🚧 Work in progress — this README is updated as each phase lands. Tracker: [`docs/plan.md`](docs/plan.md)

## Status
- [x] Setup — Next.js + Neon + Drizzle
- [x] Schema — normalized, multi-center ready
- [x] Seed — from the provided JSON
- [ ] Must-build features — student picker, my courses, recommend next, enroll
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
- **Date shift:** the JSON dates end on 2026-10-05, so as-is everyone would be at-risk. The seed shifts all dates forward so the latest activity is "now"; gaps stay the same. Re-run `npm run db:seed` before a demo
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
- Drafting this README
