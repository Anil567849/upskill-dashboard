This is the take-home for the Upskill dashboard interviews.

Time: 2 days.
Stack: open.
Claude: allowed. Write what you used it for in the README.
Seed: Refer to the attached JSON(in zip). Keep the catalog small. Do not invent a large course list.

Product
Upskill is an internal learning dashboard.
Learners set goals and take courses that have prerequisites.
Coaches need a fast view of who is on track and who is at risk.
Build for that job. Do not build a course catalog.

Must build
1. Student picker. Show goals, earned skills, and active days in the last 7 days.
2. My courses. Show percent complete. Mark on-track or at-risk. At-risk means inactive for more than 3 days.
3. Recommend next. Show one top course and a short reason. Use prerequisites and goals.
4. Enroll. Update the UI after enroll.
5. Seed at least 3 students. Handle empty, loading, and error states. Make the UI usable on a phone.

Rules
A skill is earned when the course that teaches it is at least 80% complete.
A course is eligible only when all of its prerequisites are complete for that student.

Schema
Use a normalized database. Do not use JSON as the source of truth.
Document tables, keys, and relationships in the README. We score the model.

Your add-ons
Ship 2 or 3 features that help learners or coaches.
We score product sense and what you choose not to build.

Multi-center
Today we have one org. Later we will run several centers.
Design the schema for that. Show what is shared and what is per-center.
A coach must see only their center. A learner must be able to move.
A short README note is enough. A full multi-tenant UI is not required.

How we score
- Product + add-ons: 30%
- Schema (incl. multi-center): 30%
- Correctness (rules + UX basics): 25%
- Clarity (README / Loom): 15%

Bonus (up to +10%)
A working deploy, a clear Loom, or one add-on that clearly lifts the product.
We add points only when it works. We do not subtract points if it is missing.

Submit
Repo link. Two screenshots or a Loom of 3 minutes or less. Deploy is optional.