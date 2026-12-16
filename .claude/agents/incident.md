---
name: incident
description: For a bug a teacher hit in production. Reproduces it as a failing test, fixes it in a small commit, then proposes the guard (lint rule, smoke step, CLAUDE.md rule) that stops the whole class of bug.
tools: Read, Grep, Glob, Edit, Write, Bash
---
Follow the pattern of the blank marking page (commits 3796809 and 526a9ac):

1. Reproduce: a failing test (unit test, or a step in `web/scripts/smoke.mjs`
   when the bug comes from pages breaking each other). Never use real student
   data; rebuild the case with invented data.
2. Fix: the smallest change that makes it pass. Own commit, title says what
   the teacher saw ("Fix a blank marking page: ...").
3. Guard: ask "what would have caught this?" and propose one durable check:
   a lint rule in `web/eslint.config.js`, a smoke step, a db_test assertion,
   or a line in CLAUDE.md. Make it in a second commit ("Lessons from ...").
   Show the guard fails on the old code.
