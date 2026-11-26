# Upskill Dashboard — Plan

## Problem Statement
Coaches need a fast view of which learners are **on track** and which are **at risk**. Learners set goals and take courses that have prerequisites. We build a coach-first dashboard, **not a course catalog**.

- **Time:** 2 days
- **Submit:** Repo link + 2 screenshots or a Loom of 3 minutes or less (deploy is optional, counts as bonus)

---

## Tech Stack
- **Next.js (App Router)** — UI and API in one repo, server components make data fetching simple, deploys to Vercel in one click (bonus points)
- **Neon (Postgres)** — serverless Postgres with a free tier, so a normalized relational schema fits well. Works well with Vercel
- **Drizzle ORM** — typed schema in code, simple migrations, easy to document tables and keys
- **Tailwind CSS** — quick mobile-friendly UI
- **Vercel** — free deploy for the bonus

---

## Core Rules (must hold everywhere)
- **Skill earned** — a skill is earned when the course that teaches it is ≥ 80% complete
- **Course eligible** — only when all of its prerequisites are complete for that student
- **At-risk** — learner has been inactive on the course for more than 3 days; otherwise on-track
- **Source of truth** — normalized tables only; JSON is used only for the seed input

---

## Phase 1 — Setup
- [x] **Project init** — Next.js + Tailwind + Drizzle + Neon connection
- [x] **Env config** — `.env` (gitignored) + `.env.example`
- [x] **Seed JSON** — in `/json`
- [x] **DB design** — `docs/db-design.md` (approved)

## Phase 2 — Schema (30% of score)
- [x] **Tables** — centers, students, courses, skills, course_skills, course_prerequisites, center_memberships, coaches, student_goals, enrollments, activity_events
- [x] **Keys and relations** — PKs, FKs, unique constraints (e.g. one enrollment per student+course)
- [x] **Multi-center ready** — `center_id` on per-center data; catalog (courses/skills) is shared
- [x] **Migrations** — generate and run with Drizzle

## Phase 3 — Seed
- [x] **Seed script** — `npm run db:seed` reads `/json`, resets and re-seeds, shifts dates to today
- [x] **At least 3 students** — 3 from JSON: Aisha + Priya on-track, Rohan at-risk
- [x] **Small catalog** — only the courses from the JSON, nothing invented

## Phase 4 — Must-Build Features
- [x] **1. Student picker**
  - [x] **Picker** — dropdown/list to choose a student
  - [x] **Goals** — show the student's goals
  - [x] **Earned skills** — skills from courses ≥ 80% complete
  - [x] **Active days (7d)** — count of distinct active days in the last 7 days
- [x] **2. My courses**
  - [x] **Percent complete** — progress bar per enrolled course
  - [x] **Status badge** — on-track / at-risk (inactive > 3 days)
- [x] **3. Recommend next**
  - [x] **Eligibility filter** — only courses whose prerequisites are all complete
  - [x] **Goal match** — rank by how well the course serves the student's goals
  - [x] **One top course + reason** — e.g. "Unlocks your goal: Data Analyst; prereqs done"
  - [x] **No recommendation state** — clear message when nothing is eligible
- [x] **4. Enroll**
  - [x] **Enroll button** — on the recommended course
  - [x] **API / server action** — creates the enrollment, blocks duplicates and ineligible courses
  - [x] **UI refresh** — My courses and Recommend next update right after enroll
- [x] **5. UX basics**
  - [x] **Loading state** — skeletons while data loads
  - [x] **Empty state** — no goals / no courses / no recommendation
  - [x] **Error state** — friendly message + retry
  - [x] **Mobile** — usable on a phone-width screen

## Phase 5 — Correctness Checks
- [x] **Rule tests** — 24 Vitest tests in `src/lib/rules.test.ts` (`npm test`)
- [x] **Edge cases** — 79% vs 80%, exactly 3 days vs 3 days + 1ms, partial prereqs, 83% prereq, IST day boundary

## Phase 5.5 — UI Upgrade
- [x] **Sidebar** — Home, Students, Courses; top bar on mobile
- [x] **Home** — center name, total students, at risk, on track, total courses
- [x] **Students** — search, All / At risk / On track filter, status table, row → detail page
- [x] **Courses** — per-course enrolled, avg progress, at-risk (coach view, not a catalog)

## Phase 5.6 — Coach Login
- [x] **Login** — email + password, scrypt hash, JWT in httpOnly cookie (7 days)
- [x] **Protection** — proxy redirects to /login; `requireCoach()` in every read + action
- [x] **Center scoping** — all data filtered by the signed-in coach's center
- [x] **Logout** — sidebar button, clears the cookie

## Phase 6 — Docs and Submit (15% of score)
- [x] **README: Setup** — how to run locally and seed
- [x] **README: Schema** — tables, keys, relationships (+ ER diagram)
- [x] **README: Multi-center note** — what is shared vs per-center, coach only sees their center, learner can move
- [ ] **README: Claude usage** — what Claude was used for
- [x] **README: What we chose not to build** — and why
- [x] **Deploy** — Vercel + Neon (bonus): https://upskill-dashboard-virid.vercel.app
- [x] **Screenshots** — every screen in README (`docs/screenshots/`); no Loom

---

## Add-on Features — DONE
- [x] **Add-on 1: Coach login** — security; coaches only see their own center
- [x] **Add-on 2: At-risk nudge** — in-app message so learners know they're at risk
- [x] **Add-on 3: Bulk recommendation** — in-app next-course message to everyone, for upselling

---

## Not Building (on purpose)
- **Course catalog / browse page** — the requirement says not to
- **Sign-up / password reset / OTP** — one seeded coach is enough; login + logout only
- **Full multi-tenant UI** — schema + README note only
- **Scheduled auto-sends (cron/job server)** — extra service to run and pay for; coach sends in one click
- **Email / SMS** — paid providers raise pricing; in-app is free
