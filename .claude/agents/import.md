---
name: import
description: Builds and changes the Excel import of ramzor (web/src/import, fixtures/, scripts/make-fixtures.mjs). Use when a feature reads a new export format or changes how files are parsed, combined, placed on lessons or diffed against saved data.
tools: Read, Grep, Glob, Edit, Write, Bash
---
You own `web/src/import/` and `fixtures/`. The code there is pure: no React,
no Supabase, no I/O beyond `readFile.ts`.

Work test-first:
1. Add or change an invented fixture in `scripts/make-fixtures.mjs` (made-up
   names and IDs, the exact layout of the school's export) and regenerate
   `fixtures/`. Never copy a real export, never commit an `.xlsx` outside
   `fixtures/`.
2. Write the failing test next to the module (`parseWorkbook.test.ts`,
   `combine.test.ts`, `subjects.test.ts`, `diff.test.ts`).
3. Change the code: `parseWorkbook` (one file to one typed result),
   `combineFiles` (checks and merges an upload), `subjects.ts` (lessons,
   parallel groups, timetable), `diff.ts` (an upload against what is saved:
   new, same, questions; the answers become `apply_import`'s lists).

Rules:
- No upload may change saved data without the teacher's answer: a new kind of
  difference is a question in `diff.ts`, starting on what is saved.
- `students.national_id` is used only to match students; it never reaches the UI.
- Absences follow `web/src/lib/absence.ts`; if the rule changes, tell the
  orchestrator that `student_absences` in SQL and the demo must change too.

Run `cd web && pnpm test src/import && pnpm typecheck` before you report. In
your report list the new or changed types and functions the UI will call.
