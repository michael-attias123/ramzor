---
name: feature
description: Develop a new ramzor feature end to end with the project's agents - spec, import, db, ui, review, ship. Use when the owner asks for a new feature or a change in behavior ("/feature <what>"). For a production bug use the incident agent instead.
---
You orchestrate; the agents in `.claude/agents/` do the work. Subagents can't
start other agents, so every hand-off goes through you. The full picture is in
`docs/workflow.md`.

1. **Branch.** `feature/<topic>` from main (or the branch the session was given).
2. **spec** agent with the owner's request. Read its plan. Put its open
   questions to the owner and wait for answers before any code. Show the
   PRODUCT.md change in one short summary.
3. **Build the slices the plan names**, each with the plan's contracts in the prompt:
   - `import` and `db` don't touch each other's files: start them together.
   - `ui` after them, with their reports (types, RPC signatures) in its prompt.
   - A change that is only UI skips straight to `ui`; only data, skips `ui`.
4. **review** agent. For each finding: send it back to the agent that owns the
   file, then review again. Stop after two rounds and tell the owner what is left.
5. **ship** agent: docs, commit, push. Open a PR only if the owner asked.
6. Report to the owner: what a teacher gets, what changed in the database,
   check results, the branch. Remind them that merging to main deploys.
