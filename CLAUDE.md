# ramzor

Traffic-light weekly behavior app for homeroom teachers. Hebrew, RTL, phone-first. Product truth: PRODUCT.md. Visual system: DESIGN.md.

## Layout
- `web/`: React 19 + Vite 8 + Tailwind 4 + TanStack Query + React Router 7. `pnpm dev`, `pnpm dev:demo` (in-browser fake Supabase, invented data), `pnpm lint|typecheck|test|build|build:demo`.
- `web/src/import/`: `parseWorkbook(rows)` (one export → typed file: the weekly table, or the per-subject "ריכוז התנהגות" summary, with or without its title), `combineFiles()` (checks and merges an upload) and `subjects.ts` (placing a summary's subjects on lessons, parallel groups, the weekday timetable). Pure; tested on `fixtures/` (invented; `scripts/make-fixtures.mjs`).
- `read-excel-file` is patched (`web/patches/`): the school's untitled export names its only sheet "", which the library skipped.
- `web/src/lib/status.ts`: the one status rule (thresholds), used by every view. Counts are aggregated in the client.
- `web/src/lib/absence.ts`: absences (a lesson the class had with no mark for the student, unless it was another group's: `other_group_lessons`). The same rule is `student_absences` in SQL; keep them in step. Absences never change a status.
- Reads of marks go page by page (`allPages` in `features/class/api.ts`): the API caps a response at 1000 rows, and a missing mark would read as an absence.
- `web/src/demo/`: the stand-in client. `rpc.ts` is a TS port of `import_week` and `set_mark`; keep it in step with the SQL.
- `supabase/migrations/`: RLS on every table via `is_class_teacher(class_id)`, explicit grants, no PUBLIC execute. `import_week` (uploads) and `set_mark` (one lesson from the app) are the only writes to marks; `marks.source` tells file marks from app marks. `import_week` replaces only the days an upload covers (its marks' days plus `p_days`), marks and `p_other_groups` alike. `lesson_plans` is the class timetable per weekday (subject names only). A student may have no `national_id` (the per-subject export has none): matched by name, given the ID when a file has it.
- `supabase/functions/admin-users/`: Edge Function for the manager's screen (create a login, set a password, delete). The only place the service role is used outside scripts. `_shared/login.mjs` holds the username rules (toLoginEmail, usernameProblem) shared with the scripts; the login screen's copy is checked against it in a test.
- Access: `class_teachers` decides which classes a user sees (`is_class_teacher`); users of one class share all its data. Managers (`app_admins`) change it through the `admin_*` SQL functions, which check `is_admin()`.
- `scripts/`: `local.sh` (laptop run), `add-teacher.mjs` and `make-admin.mjs` (the first user and manager), `make-fixtures.mjs`, `db-test.sh`.

## Rules
- Never commit real Excel exports. `*.xlsx` is ignored except `fixtures/`, and CI enforces it.
- Never select, show or log `students.national_id` in the UI; it only matches students across weeks.
- No telemetry and no localStorage cache of student data (the demo's own fake data excepted).
- Copy is Hebrew, gender-neutral plural; every error is one plain sentence.
- Status is never color alone: color + word + shape (octagon / triangle / circle).
- Numbers and dates go in `<span class="num">`. Use logical CSS (`ms-`, `pe-`, `start-`).
- Design work: the impeccable skill (`.claude/skills/impeccable`); read `reference/craft-floor.md` before UI edits; run `npx impeccable detect web/src`.
- Checks before pushing: the web checks above and `./scripts/db-test.sh`.
