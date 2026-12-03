---
name: write-phase
description: Draft one phase of the school report (implementation, completion, problems or conclusion) from the devlog, tasks and git history.
disable-model-invocation: true
argument-hint: "[implementation | completion | problems | conclusion]"
---

Draft the **$ARGUMENTS** phase of the report into `docs/report/$ARGUMENTS.md`.

Sources, in this order: `docs/devlog.md`, ticked tasks in `docs/tasks.md`, `docs/decisions/`, and `git log --oneline`. Use only what these show actually happened.

What each phase must cover (from the assignment):

- **implementation:** how the work started, how the project is built up, which parts were made first, how features were developed. Problems and solutions: techniques that didn't work as planned, code that got messy, features that gave wrong results.
- **completion:** finishing the project, testing the whole solution, improvements and optimisation, publishing. Problems and solutions: things that worked locally but not in production, small bugs at the end.
- **problems:** a clear summary of all major problems, each as **Problem** / **Solution**, grouped by theme.
- **conclusion:** what was achieved, what was learned, what could be improved.

Rules:
- English, headings per the assignment, short paragraphs.
- Every problem is written as **Problem:** … **Solution:** …
- Where Alex's own reflection is needed (what he learned, what he'd do differently), insert `[TODO: Alex – …]` instead of writing it for him.
- Link screenshots from `docs/images/` where they help.
- When done, list the TODO markers left in the file.
