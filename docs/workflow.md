# Developing a feature: the agent workflow

How a change goes from an idea to production in ramzor, drawn from the
history of the repository (PRs 1–13). Each stage is an agent in
`.claude/agents/`; the `/feature` skill (`.claude/skills/feature/`) runs them in
order. Production bugs take the `incident` path.

```
request ──► spec ──► import ─┐
                 └─► db ─────┴─► ui ──► review ──► ship ──► PR ──► merge = deploy
                                          ▲   │
                                          └───┘ findings go back to the owner agent
```

| Agent | Owns | Done when |
|---|---|---|
| `spec` | PRODUCT.md, DESIGN.md, README.md | The capability is written in the product's words, the slices and contracts are named, open questions are answered by the owner |
| `import` | `web/src/import/`, `fixtures/`, `scripts/make-fixtures.mjs` | An invented fixture and a test for every new case; `pnpm test src/import` passes |
| `db` | `supabase/`, `web/src/demo/`, `features/class/api.ts` | New migration with RLS and grants; `db_test.sql` covers it; the demo port matches; `./scripts/db-test.sh` passes |
| `ui` | `web/src/features/`, `components/`, `app/`, `scripts/smoke.mjs` | Queries in `queries.ts`; copy, `.num`, status shapes per the rules; smoke step for a new page; `impeccable detect` clean |
| `review` | nothing (read-only) | Every CI check run, the diff audited against CLAUDE.md, findings listed or "none" |
| `ship` | docs, git | Docs match the code; one commit in the house style; branch pushed |
| `incident` | whatever the bug needs | Failing test, fix commit, then a guard commit ("Lessons from …") |

## Why this shape

- **Product truth first.** Every feature commit changed PRODUCT.md (and
  usually DESIGN.md, README.md, CLAUDE.md) in the same commit as the code.
  The spec stage writes it before the code, so the code has something to match.
- **Pure import, tested on invented files.** Every new export format came
  with fixtures from `make-fixtures.mjs` and tests next to the parser. Real
  exports are minors' data and never enter the repo.
- **SQL and its twins move together.** Migrations came with `db_test.sql`
  assertions and the same logic in `web/src/demo/rpc.ts`; the absence rule
  lives in both SQL and `lib/absence.ts`. One agent owns all of them so they
  can't drift.
- **import and db run in parallel.** They share only the contracts the spec
  names (types, RPC arguments), not files.
- **Review is separate from building.** The agent that wrote the code doesn't
  judge it. It runs what CI runs (lint, typecheck, test, build, demo build,
  smoke, db test, impeccable, the xlsx guard) and checks the principles:
  privacy of minors, no silent overwrite, undo, color never alone.
- **Incidents leave a guard.** The blank marking page (PR 12) was fixed in one
  commit and followed by a second (PR 13) that made the class of bug
  impossible: queries only in `queries.ts`, a lint rule, CrashBoundary, the
  smoke walk.

## Branches and deploys

- One branch per feature (`feature/<topic>`, `claude/<…>` in cloud sessions),
  one PR, merged into `main`.
- CI runs on every push: web, db, design, xlsx-guard, security.
- **Every merge to main goes live**: db tests, `supabase db push`, Edge
  Functions, then the Cloudflare Pages build (`docs/deploy.md`). Never push to
  main directly; never edit a migration that is already on main.
- Old write paths stay one release for older clients, then a later migration
  removes them (`import_week` is due).

## Using it

In Claude Code:

```
/feature let teachers add a note to a student's week
```

Or call one agent directly, e.g. "use the review agent on this branch" or
"use the incident agent: the day report is empty for week 12".
