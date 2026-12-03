---
name: log-problem
description: Add an entry to docs/devlog.md when a problem, bug or surprise comes up during the work.
argument-hint: "[short description of the problem]"
---

Append one entry to the bottom of `docs/devlog.md` about: $ARGUMENTS

Use exactly this format, filled in from what actually happened in this session (ask me if a part is unknown, don't guess):

```markdown
### YYYY-MM-DD – <short title>

- **Phase:** implementation | completion
- **Task:** <task id from docs/tasks.md, or "none">
- **Problem:** <what went wrong or was unexpected, with the exact error message if there was one>
- **Cause:** <why it happened, once known>
- **Solution:** <what fixed it, and how it was verified>
- **Lesson:** <one sentence to remember next time>
```

Never edit or reorder existing entries.
