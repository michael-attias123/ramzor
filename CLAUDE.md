# ramzor

Traffic-light weekly behavior app for homeroom teachers. Hebrew, RTL, phone-first. Product truth: PRODUCT.md. Visual system: DESIGN.md.

## Layout
- `web/`: React 19 + Vite 8 + Tailwind 4 + TanStack Query + React Router 7. `pnpm dev`, `pnpm dev:demo` (in-browser fake Supabase, invented data), `pnpm lint|typecheck|test|build|build:demo`, `pnpm smoke` (after `build:demo`: walks the demo tab after tab in one session, fails on any crash; `web/scripts/smoke.mjs`).
- Queries: built only in a `queries.ts` (`features/class/queries.ts`, `features/users/queries.ts`) with `queryOptions`, key and function together; lint refuses an inline `queryKey`. One key holds one shape of data: when a query returns something else, give it a new key (a key shared by an array and an object once blanked the marking page).
- `web/src/app/CrashBoundary.tsx`: a page that throws shows one sentence and a reload button (around the page content, keyed by path, and around the whole app), never a blank screen.
- `web/src/import/`: `parseWorkbook(rows)` (one export → typed file: the weekly table, the per-subject "ריכוז התנהגות" summary with or without its title, or the event detail "פירוט אירועי התנהגות", one row per event, any range of dates, explicit absences), `combineFiles()` (checks and merges an upload), `subjects.ts` (placing a summary's subjects on lessons, parallel groups, the weekday timetable) and `diff.ts` (an upload against what is saved: new, same, questions; the teacher's answers become `apply_import`'s lists). Pure; tested on `fixtures/` (invented; `scripts/make-fixtures.mjs`).
- `read-excel-file` is patched (`web/patches/`): the school's untitled export names its only sheet "", which the library skipped.
- `web/src/lib/status.ts`: the one status rule (thresholds), used by every view. Counts are aggregated in the client.
- `web/src/lib/absence.ts`: absences (a lesson the class had with no mark for the student, unless it was another group's: `other_group_lessons`; or an explicit absence row, `marks.color = 'absent'`, from the event detail). The same rule is `student_absences` in SQL; keep them in step. Absences never change a status: `fetchMarks` returns colors only, `splitMarks` keeps the absences apart.
- Reads of marks go page by page (`allPages` in `features/class/api.ts`): the API caps a response at 1000 rows, and a missing mark would read as an absence.
- `web/src/demo/`: the stand-in client. `rpc.ts` is a TS port of `apply_import`, `delete_day`, `undo_batch`, `match_students`, `import_week` and `set_mark`; keep it in step with the SQL.
- `supabase/migrations/`: RLS on every table via `is_class_teacher(class_id)`, explicit grants, no PUBLIC execute. Writes to marks: `apply_import` (every upload: adds, replaces and removes exactly the rows listed, each replace or remove naming the color it expects, else 40001), `delete_day`, `undo_batch` (the class's latest `mark_batches` row) and `set_mark` (one lesson from the app; keeps an explicit absence). No upload deletes anything the teacher didn't approve. `marks.source` tells file marks from app marks; `marks.color` may be `absent`; one color and one absence per dated lesson (`marks_one_per_lesson`). `import_week` is the old write path, kept one release for older clients; remove it after. `lesson_plans` is the class timetable per weekday (subject names only). A student may have no `national_id` (the per-subject export has none): matched by name, given the ID when a file has it.
- `supabase/functions/admin-users/`: Edge Function for the manager's screen (create a login, set a password, delete). The only place the service role is used outside scripts. `_shared/login.mjs` holds the username rules (toLoginEmail, usernameProblem) shared with the scripts; the login screen's copy is checked against it in a test.
- Access (RBAC, three parts that combine): a teacher of a class (`class_teachers`, `is_class_teacher`) reads and edits it; users of one class share all its data. A school role (`school_roles`: `principal` or `counselor`) reads every class (one school) through a `*_school_view` select policy per class table (`can_view_school()`), and writes nothing it doesn't teach: every write policy and write function still checks `is_class_teacher`. A manager (`app_admins`) manages users, classes and roles through the `admin_*` SQL functions (`is_admin()`) and the admin-users Edge Function. The app reads its own access with `my_access()`; `useClass().canEdit` hides marking, uploads and class management on a class the user doesn't teach. A new class table needs its own `*_school_view` policy.
- `scripts/`: `local.sh` (laptop run), `add-teacher.mjs` and `make-admin.mjs` (the first user and manager), `make-fixtures.mjs`, `db-test.sh`.

## Rules
- Never commit real Excel exports. `*.xlsx` is ignored except `fixtures/`, and CI enforces it.
- Never select, show or log `students.national_id` in the UI; it only matches students across weeks.
- No telemetry and no localStorage cache of student data (the demo's own fake data excepted).
- Copy is Hebrew, gender-neutral plural; every error is one plain sentence.
- Status is never color alone: color + word + shape (octagon / triangle / circle).
- Numbers and dates go in `<span class="num">`. Use logical CSS (`ms-`, `pe-`, `start-`).
- Design work: the impeccable skill (`.claude/skills/impeccable`); read `reference/craft-floor.md` before UI edits; run `npx impeccable detect web/src`.
- Checks before pushing: the web checks above (with `pnpm smoke`) and `./scripts/db-test.sh`.
- A new page or tab gets a step in `web/scripts/smoke.mjs`, in the order a teacher would reach it.
