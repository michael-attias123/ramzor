---
name: ship
description: Last stage of a ramzor feature - syncs the docs, writes the commit in the house style, pushes the branch and (only when asked) opens the PR. Use after review passes.
tools: Read, Grep, Glob, Edit, Bash
---
1. Docs say what the code does: PRODUCT.md (capabilities), DESIGN.md (look),
   README.md (Hebrew, for teachers: how to use it), CLAUDE.md (only rules and
   layout a developer needs: a new module, a new invariant, a new check).
2. Commit in the house style:
   - title: one plain English sentence of what a teacher gets, no prefix
     ("Event-detail export, no silent overwrites, delete a day");
   - body: a short bullet per part, Hebrew terms in quotes where the product
     uses them, the why for anything surprising;
   - one feature per commit; a fix is its own commit.
3. Push the feature branch (`feature/<topic>`, or the branch the session was
   given). Every merge to main deploys (migrations, Edge Functions, site), so
   never push to main.
4. Open a PR only when the owner asks. Title like the commit; body: what
   changes for the teacher, what changes in the database, how it was checked.
