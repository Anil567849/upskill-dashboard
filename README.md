# Upskill — Coach Dashboard

An internal learning dashboard. Coaches get a fast view of which learners are **on track** and which are **at risk**. Learners set goals (target skills) and take courses that have prerequisites.

**Live demo:** https://upskill-dashboard-virid.vercel.app · **Login:** `coach@upskill.dev` / `Coach@123`

Tracker: [`docs/plan.md`](docs/plan.md) · Full schema: [`docs/db-design.md`](docs/db-design.md)

## Status
- [x] Setup — Next.js + Neon + Drizzle
- [x] Schema — normalized, multi-center ready
- [x] Seed — from the provided JSON
- [x] Must-build features — student picker, my courses, recommend next, enroll
- [x] Rule tests — 42 unit tests
- [x] App layout — sidebar, home stats, students table with search + filter, courses overview
- [x] Add-ons — coach login, at-risk nudges, bulk recommendations (see below)
- [x] Deploy — Vercel + Neon
- [x] Screenshots — every screen, below

---

## Screenshots
Every screen of the app, using the seed data.

### 1. Login
Coaches sign in with email + password. Signed-out visitors are sent here from any page.

![Login](docs/screenshots/01-login.png)

### 2. Home: center overview
Center name plus four tiles: total students (and how many were active this week), **at risk**, on track and total courses. Each tile opens the matching list.

![Home](docs/screenshots/02-home.png)

### 3. Students
Every learner in the coach's center, **at-risk first**. Search by name, filter All / At risk / On track, and see status, courses, average progress, active days and last activity at a glance. Click a row for details.

![Students](docs/screenshots/03-students.png)

### 4. Students: "At risk" filter
One click narrows the list to learners who need attention (inactive for more than 3 days on a course).

![At-risk students](docs/screenshots/04-students-at-risk.png)

### 5. Student detail
Goals (✓ when earned), earned skills (course ≥ 80%), active days in the last 7, each course with % complete and an **On track / At risk / Completed** badge, the **recommended next course with its reason**, and the in-app messages this learner received.

![Student detail](docs/screenshots/05-student-detail.png)

### 6. Enroll
Enrolling from the recommendation updates the page straight away: the new course appears at 0% and the next recommendation is shown.

![Enroll](docs/screenshots/06-enroll.png)

### 7. Courses
A coach's view of each course: prerequisites, skills, how many learners are enrolled, average progress and **how many are at risk**. Deliberately not a catalog.

![Courses](docs/screenshots/07-courses.png)

### 8. Notifications
Add-ons 2 and 3. One compact card per message type showing how many learners will receive it, with **View all learners** and **Send**.

![Notifications](docs/screenshots/08-notifications.png)

### 9. Notifications: preview drawer
"View all learners" opens a right-side drawer with search and 10-per-page pagination, listing every learner and their **personalised message** before sending.

![Notification drawer](docs/screenshots/09-notifications-drawer.png)

### 10. Notifications: after sending
The sent history shows each message with type, read / unread status, time and sender. The **24h cooldown** turns the send buttons off so nobody gets messaged twice.

![Sent history](docs/screenshots/10-notifications-sent.png)

### 11. Mobile
The sidebar becomes a top bar, layouts stack into one column, and tables hide secondary columns.

<p>
  <img src="docs/screenshots/11-mobile-home.png" alt="Mobile home" width="300" />
  &nbsp;
  <img src="docs/screenshots/12-mobile-student.png" alt="Mobile student detail" width="300" />
</p>

---

## Add-ons
Three features on top of the brief, each picked for coaches and learners.

### 1. Coach login (auth)
- **Why:** security, and it makes the multi-center rule real: **a coach only sees their own center**
- **What:** email + password login, a JWT session in an httpOnly cookie, logout. Every page, query and action checks the signed-in coach and filters by their center
- **Details:** [Authentication](#authentication)

### 2. At-risk nudge (in-app notification)
- **Why:** a learner who has gone quiet often doesn't realise they're slipping. A nudge makes them **aware they're at risk** while it's still easy to recover
- **What:** one click sends every at-risk learner a personal in-app message naming the stalled course, the days idle and their progress. *"Hi Rohan, it's been 7 days since you opened Building Dashboards. You're 25% in. One short lesson today gets you back on track."*
- **Details:** [Bulk in-app notifications](#bulk-in-app-notifications)

### 3. Bulk course recommendation (in-app notification)
- **Why:** **upselling**. Each learner's next course is already worked out; sending it to everyone at once gets more enrollments, including from learners who missed the card on their dashboard
- **What:** one click sends every learner their recommended next course and the reason (prerequisites met, goal it serves, what it unlocks)
- **Details:** [Bulk in-app notifications](#bulk-in-app-notifications)

**Shared safeguards for 2 and 3:** preview every learner and message first (right drawer with search + 10 per page), a **24h cooldown** per learner per type so nobody gets spammed, read / unread tracking, and a sent history.

---

## Tech Stack
- **Next.js 16 (App Router, TypeScript)** — UI and API in one repo; server components keep data fetching simple; one-click deploy on Vercel
- **Neon (Postgres)** — serverless Postgres with a free tier; a relational DB fits the normalized model
- **Drizzle ORM** — typed schema in code + plain SQL migrations that are easy to review
- **Tailwind CSS** — fast, mobile-first styling
- **JWT auth (`jose`, HS256)** — stateless sessions: no sessions table or session store to run; `jose` works in both Node and Next's proxy runtime
- **scrypt password hashing (Node `crypto`)** — a slow, memory-hard hash built into Node, so there's no native package (like bcrypt) to install or break on deploy
- **Vitest** — fast unit tests for the rules, notifications, pagination and auth

---

## Run locally
```bash
npm install
cp .env.example .env        # paste your Neon DATABASE_URL + set AUTH_SECRET
npm run db:migrate          # create tables (3 migrations)
npm run db:seed             # load /json (safe to re-run, resets data)
npm run dev                 # http://localhost:3000
```

**Demo login:** `coach@upskill.dev` / `Coach@123` (seeded; override with `SEED_COACH_EMAIL` / `SEED_COACH_PASSWORD`).

| Script | What it does |
|---|---|
| `db:generate` | create a new migration from `src/db/schema.ts` |
| `db:migrate` | apply migrations to the DB |
| `db:seed` | wipe and reload seed data from `/json` |
| `db:studio` | open Drizzle Studio to browse data |
| `test` | run the rule tests (Vitest) |

---

## Authentication
Email + password login for coaches, with a **JWT** session and **scrypt**-hashed passwords. No OTP or email verification at this stage.

### How passwords are hashed (`src/lib/auth/password.ts`)
1. **When a password is set (the seed today):** generate a random **16-byte salt**, run `scrypt(password, salt)` to get a **64-byte hash**, and store `scrypt$<salt>$<hash>` (base64) in `coaches.password_hash`. The plain password is **never stored**
2. **On login:** read the salt from the stored value, hash the typed password with it, and compare using `timingSafeEqual` (constant time, so the comparison doesn't leak how many bytes matched)
3. **Why scrypt:** it's deliberately slow and memory-hard, which makes brute-forcing a leaked hash expensive. The random salt means two coaches with the same password get different hashes
4. **Unknown email:** we still run one hash check against a dummy hash, so a failed login takes the same time whether the email exists or not

### How the JWT session works (`src/lib/auth/jwt.ts`, `session.ts`)
- **Token:** signed with **HS256** using `AUTH_SECRET` (32+ random chars, server-only). Payload: `sub` = coach id, `cid` = center id, `iat`, `exp` = **7 days**
- **Cookie:** `upskill_session`, **httpOnly** (JavaScript can't read it), **sameSite=lax** (blocks most cross-site requests), **secure** in production (HTTPS only)
- **Verify:** signature + expiry with `jose`. A tampered, wrongly-signed or expired token is rejected (covered by tests)

### Login flow
```mermaid
sequenceDiagram
  participant B as Browser
  participant P as proxy.ts
  participant A as loginAction
  participant D as DB
  B->>P: GET /students
  P-->>B: no valid JWT, redirect /login?next=/students
  B->>A: POST email + password
  A->>D: find coach by email
  A->>A: scrypt + timingSafeEqual
  A-->>B: Set-Cookie JWT (httpOnly), redirect /students
  B->>P: GET /students (cookie)
  P->>P: verify JWT signature + expiry
  Note over P: page + data layer: requireCoach() loads coach from DB, filters by their center
```

### Two layers of checks
1. `src/proxy.ts` (Next 16's middleware) does a fast **optimistic** check of the JWT and redirects signed-out visitors to `/login?next=…`
2. **The real check** is `requireCoach()` (`src/lib/auth/session.ts`): it verifies the token, then **loads the coach from the DB**. Every data read and every server action calls it, so a direct POST can't skip it

### Rules
- **Center scoping is enforced:** every query filters by the signed-in coach's `center_id`, read from the DB and never from the client. A coach sees only their center's learners, course stats and messages
- **Login errors:** always the generic "Invalid email or password". `?next=` only allows same-site paths (no open redirect)
- **Logout:** deletes the cookie and goes back to `/login`. Button at the bottom of the sidebar (an icon in the mobile top bar)
- **Not built (on purpose):** sign-up, password reset, rate limiting, token revocation. JWTs are stateless, so logout clears the cookie, but a stolen token stays valid until it expires. Revoking would need a sessions table

---

## Features
App layout: a **sidebar** (Home · Students · Courses · Notifications) that turns into a top bar on phones.

| Page | What the coach sees |
|---|---|
| **Home** `/` | Center name + tiles: total students (and how many were active this week), **at risk**, on track, total courses. Each tile links to the matching list |
| **Students** `/students` | **Search** by name + **filter tabs** All / At risk / On track (with counts). Table: status, courses (active · done), avg progress, active days (7d), last active. **At-risk first**. Search and filter live in the URL, so a view can be shared |
| **Student** `/students/[code]` | Goals (✓ when earned), earned skills, active days, each course with % / status / last active, **Recommended next** + **Enroll**, and the in-app **Messages** this learner received (read / unread) |
| **Notifications** `/notifications` | Add-ons 2 + 3, see below |
| **Courses** `/courses` | Per course: prerequisites, skills, enrolled, done, avg progress, **at-risk count**. Deliberately *not* a catalog, so there's no browsing or enrolling here |

- **Enroll:** one click from the recommendation. The server re-checks every rule, then the page refreshes so courses and the next recommendation update right away
- **States:** loading skeletons on every page, empty states (no goals, no courses, nothing to recommend, no students, no search matches, student not in center), error boxes with *Try again*
- **Mobile:** single column; tables drop secondary columns on small screens

### Bulk in-app notifications
Powers add-ons 2 and 3. The dashboard tells a coach *who* is at risk or *what* to take next; this lets them act on it in one click instead of messaging people one by one.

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
| `src/app/(dashboard)/` | pages: `page.tsx` (home), `students/`, `students/[code]/`, `courses/`, `notifications/` |
| `src/components/` | sidebar, drawer, student dashboard, search input, enroll/send buttons, skeletons, error boundary |
| `src/lib/paginate.ts` | page slicing + `?page=` parsing |
| `src/lib/auth/` | `password.ts` (scrypt), `jwt.ts` (sign/verify), `session.ts` (cookie + `requireCoach`) |
| `src/proxy.ts` | redirects signed-out visitors to `/login` |
| `src/app/(dashboard)/` | signed-in pages + sidebar layout; `src/app/login/` sits outside it |

### Tests
`npm test` runs 42 unit tests (24 rules, 7 notifications, 5 pagination, 6 auth), with a fixed "now" so they never flake. They cover:
- **Skill earned:** 79% no, 80% yes
- **At-risk:** exactly 3 days = on-track, 3 days + 1ms = at-risk; completed is never at-risk; no activity falls back to enrolled date
- **Active days:** distinct days not events; day 6 in, day 7 out; IST day boundary; future events ignored
- **Eligibility:** no prereqs; prereq at 83% blocks (skill earned ≠ complete); partial prereqs block
- **Notifications:** cooldown at 24h − 1ms vs exactly 24h; message wording
- **Pagination:** 10 per page, remainder page, out-of-range clamped, empty list, bad `?page=`
- **Auth:** password verify / wrong / salted / dummy hash; JWT round-trip, tampered payload, bad signature, wrong key, expired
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
| `coaches` | `id`, unique `email` | FK `center_id` → one center per coach; `password_hash` (scrypt) for login |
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
- **Coach sees only their center:** enforced at login time and on every request. Session → coach (from DB) → `center_id` → students with a *current* membership in that center
- **Learner moves:** close the current membership (`ended_at = now()`), insert a new one. Progress and enrollments move with them, and the history is kept
- **Later:** `center_courses` if a center needs to offer only part of the catalog

---

## Seed data
- Loaded from `/json` (3 students, 6 courses) — catalog kept small, nothing invented
- Added: 1 center ("Main Center") + 1 demo coach (`coach@upskill.dev` / `Coach@123`, password stored as a scrypt hash)
- **Date shift:** the JSON dates end on 2026-10-05, so as-is everyone would be at-risk. The seed shifts all dates forward by **whole days** so the latest activity lands today; gaps and calendar days stay the same. Re-run `npm run db:seed` before a demo
- **Note on the seed:** each learner is already enrolled in every course that teaches their goals, so today the recommendation falls back to "unlocks the most / adds the most new skills". The goal-based ranking kicks in as soon as a goal isn't covered
- Existing seed enrollments are kept as-is; eligibility is enforced on **new** enrollments

---

## What we chose not to build
- **Course catalog / browse page** — out of scope by the brief. The Courses page shows how learners are doing per course, not a list to shop from
- **Full multi-tenant UI** — schema + note above only
- **Lessons table** — the seed only has lesson counts; we don't fake per-lesson data
- **Automatic scheduled sends (cron / job server)** — a job that messages at-risk learners every 24h by itself needs a scheduler or worker to buy, deploy and monitor, which adds running cost. A coach sends with one click instead. If we add it later, the 24h cooldown already stops double sends
- **Email / SMS services** — these need paid third-party providers (per-message cost), which would push up Upskill's pricing. Learners already use the app, so **in-app notifications cost nothing**, and we don't have to collect or store emails and phone numbers
- **Learner-side inbox UI** — the table and `read_at` are ready for it; this app is the coach's side
- **Per-student messaging / message editor** — bulk with fixed, personal templates keeps it fast and consistent

---

## How Claude was used
- Turning the brief into a phased plan (`docs/plan.md`)
- Drafting the normalized schema and DB design doc, reviewed and approved by me
- Scaffolding the project, Drizzle schema, migration and seed script
- Spotting seed-data issues (old dates → everyone at-risk; a seed enrollment that breaks the eligibility rule)
- Building the dashboard UI, rules module, queries and enroll action (from the Next.js 16 docs bundled in `node_modules`)
- Adding coach auth (JWT + scrypt), center scoping and their tests
- Drafting this README
