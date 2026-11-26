# DB Design — Upskill

> Status: **Approved and built** — `src/db/schema.ts`, migration `drizzle/0000_init.sql`, seed `scripts/seed.ts`.

## Principles
- **Normalized** — every fact is stored once; JSON is only the seed input
- **Store facts, derive status** — percent, earned skills, at-risk, eligibility and recommendation are computed in queries, never stored, so they can't go stale
- **Keys** — integer identity PKs + a unique natural key (`slug` / `code`) for readability and for mapping the seed
- **Multi-center ready** — the catalog is shared, people are scoped to a center

---

## ER Diagram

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

---

## Shared tables (one catalog for all centers)

### `skills`
| Column | Type | Notes |
|---|---|---|
| id | int PK | identity |
| slug | text | **unique** — `react`, `sql`, `user-research` |
| name | text | display name |

### `courses`
| Column | Type | Notes |
|---|---|---|
| id | int PK | identity |
| code | text | **unique** — seed id `c1`…`c6` |
| title | text | |
| total_lessons | int | `> 0` — moved here from `progress.json`, it's a property of the course |

### `course_skills` — course ↔ skill (many-to-many)
| Column | Type | Notes |
|---|---|---|
| course_id | FK → courses | |
| skill_id | FK → skills | |
| | | **PK (course_id, skill_id)** |

### `course_prerequisites` — course ↔ course (self many-to-many)
| Column | Type | Notes |
|---|---|---|
| course_id | FK → courses | the course that has the requirement |
| prerequisite_course_id | FK → courses | the course that must be done first |
| | | **PK (course_id, prerequisite_course_id)**, CHECK not equal (no self-loop) |

---

## Per-center tables

### `centers`
| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| slug | text | **unique** |
| name | text | today: one row, "Main Center" |

### `coaches`
| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| center_id | FK → centers | **a coach belongs to exactly one center** |
| name, email | text | email **unique**, lowercased; login id |
| password_hash | text | scrypt hash (migration `0002`); existing rows got an unusable `!` until a password is set |

### `center_memberships` — which center a learner is in, with history
| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| student_id | FK → students | |
| center_id | FK → centers | |
| started_at | timestamptz | |
| ended_at | timestamptz null | `null` = current center |
| | | **partial unique index (student_id) WHERE ended_at IS NULL** → only one current center |

---

## Learner tables (follow the learner across centers)

### `students`
| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| code | text | **unique** — seed id `s1`…`s3` |
| name | text | |

### `student_goals` — goals are target skills
| Column | Type | Notes |
|---|---|---|
| student_id | FK → students | |
| skill_id | FK → skills | |
| | | **PK (student_id, skill_id)** |

### `enrollments`
| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| student_id | FK → students | |
| course_id | FK → courses | |
| enrolled_at | timestamptz | |
| completed_lessons | int | default 0, CHECK `>= 0` (≤ total checked in app/seed) |
| | | **unique (student_id, course_id)** → no double enroll |

### `activity_events` — one row per learning session
| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| enrollment_id | FK → enrollments | on delete cascade |
| occurred_at | timestamptz | index on (enrollment_id, occurred_at) |

- **last active** for a course = `max(occurred_at)`; falls back to `enrolled_at` if no events yet
- **active days (7d)** = count of distinct days across all of the student's events in the last 7 days

### `notifications` — a learner's in-app inbox (Add-on 1, migration `0001`)
| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| student_id | FK → students | the inbox it lands in; on delete cascade |
| coach_id | FK → coaches | who sent it; scopes history to the coach's center |
| course_id | FK → courses null | the stalled / recommended course; set null if course removed |
| type | enum | `at_risk_nudge` \| `recommendation` |
| message | text | final rendered text |
| created_at | timestamptz | index (student_id, type, created_at) → 24h cooldown lookup + inbox order |
| read_at | timestamptz null | null = unread; set by the learner app. CHECK `read_at >= created_at` |

---

## How the rules map to the data
- **Percent complete** — `completed_lessons / courses.total_lessons`
- **Course complete** — `completed_lessons = total_lessons` (100%)
- **Skill earned** — student has an enrollment ≥ 80% in any course that teaches the skill (`course_skills`)
- **Eligible** — every row in `course_prerequisites` for the course is complete for the student
- **At-risk** — not complete AND last active > 3 days ago. Completed courses show **Completed**, not at-risk
- **Recommend next** — not enrolled + eligible, ranked by how many of the student's goal skills it teaches and doesn't already have
- **Coach scope** — coach → `center_id` → students with a current `center_memberships` row in that center
- **Learner moves** — close the current membership (`ended_at = now`) and insert a new one; enrollments and progress move with them because they hang off the student, not the center

---

## Shared vs per-center — summary
- **Shared:** skills, courses, course_skills, course_prerequisites, students (global identity)
- **Per-center:** centers, coaches, center_memberships
- **Follows the learner:** student_goals, enrollments, activity_events, notifications (scoped via the sending coach)
- **Later (not building now):** `center_courses` if a center needs to offer only part of the catalog

---

## Seed mapping (`/json` → tables)
- `courses.json` → courses + skills (unique set from `skillsTaught`) + course_skills + course_prerequisites
- `students.json` → students + student_goals; every student gets a membership in "Main Center"
- `enrollments.json` → enrollments.enrolled_at
- `progress.json` → enrollments.completed_lessons, courses.total_lessons, one activity_event at `lastActiveAt`
- Plus 1 center + 1 coach (not in the JSON, needed for the multi-center model)

---

## Decisions to approve ⚠️
1. **Seed dates are old.** The latest activity is 2026-10-05, today is 2026-11-26, so as-is **everyone is at-risk with 0 active days**. Proposal: the seed **shifts all timestamps forward** so the latest activity is "today" and the gaps stay the same. Result:
   - Aisha: React Basics on-track, JS Essentials on-track, 2 active days
   - Rohan: Building Dashboards **at-risk** (7 days idle)
   - Priya: User Research on-track
2. **"Complete" for prerequisites = 100%** (80% only earns the skill). Note: in the seed Aisha is in React Basics while JS Essentials is at 83%. We keep the existing seed enrollment and enforce eligibility on **new** enrolls only.
3. **Goals = skills.** The seed goals are skill slugs, so `student_goals` points to `skills`.
4. **No lessons table.** The seed only has lesson counts, so we store `completed_lessons` and don't make up per-lesson data.
