---
name: next-task
description: Pick the next open task from docs/tasks.md, plan it, implement it, verify it and stage the changes for review.
disable-model-invocation: true
argument-hint: "[task id, optional]"
---

Work on one task from `docs/tasks.md`. If an ID was given ($ARGUMENTS), use that task; otherwise take the first unticked task whose dependencies are all ticked.

1. **Read.** Open the task, its acceptance criteria, and the files it touches. Re-read the relevant parts of `CLAUDE.md` and `docs/research.md`.
2. **Plan.** Write a short plan: files to create or change, the approach, tests you'll add, and anything unclear or risky. **Stop and wait for my OK.** If the task is bigger than about an hour of work, propose how to split it instead.
3. **Implement** the approved plan. Keep the change as small as the task allows. No unrelated refactors.
4. **Test.** Add or update tests for the new behaviour (see the testing rules).
5. **Verify.** Run `bun run lint`, `bun run typecheck` and `bun run test`. Fix failures until all three pass. For UI tasks, also describe what I should check manually in the browser.
6. **Log.** If anything went wrong or behaved unexpectedly along the way, add a devlog entry (same format as `/log-problem`).
7. **Tick** the task's checkbox in `docs/tasks.md`.
8. **Stage** the changed files with `git add` (never commit).
9. **Review.** Always run the `reviewer` agent on the staged diff; never skip it. Fix blockers and clear-cut "should fix" findings, re-run the checks from step 5, and re-stage. Leave anything that needs my judgement unfixed and list it in the report.
10. **Report** in a few lines: what changed, how it was verified, the reviewer's verdict (what it found, what you fixed, what is left for me), what I should look at in review, and a suggested Conventional Commit message, for example `feat(search): add debounced TMDB autocomplete`.
