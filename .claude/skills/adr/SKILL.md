---
name: adr
description: Write a short architecture decision record in docs/decisions/ for a bigger technical choice.
disable-model-invocation: true
argument-hint: "[decision title]"
---

Create a new decision record for: $ARGUMENTS

1. Find the highest number in `docs/decisions/` and use the next one, zero-padded to four digits: `NNNN-kebab-case-title.md`.
2. Use this template and keep it under one page:

```markdown
# NNNN. <Title>

- **Status:** Accepted
- **Date:** YYYY-MM-DD

## Context
<the problem or force that made a decision necessary>

## Decision
<what was decided, in one or two sentences>

## Alternatives considered
- <option>: <why not>

## Consequences
<what becomes easier, what becomes harder, what to watch for>
```

3. If the decision changes something in `CLAUDE.md` or `docs/research.md`, point out exactly what should change and ask me before editing those files.
