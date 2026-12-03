# Devlog

Problems, surprises and their solutions, in the order they happened. This is the raw material for the implementation, completion and problems sections of the report. Add entries with `/log-problem`; never rewrite old ones.

Entry format:

```markdown
### YYYY-MM-DD – <short title>

- **Phase:** implementation | completion
- **Task:** <task id from docs/tasks.md, or "none">
- **Problem:** <what went wrong or was unexpected, with the exact error message if there was one>
- **Cause:** <why it happened, once known>
- **Solution:** <what fixed it, and how it was verified>
- **Lesson:** <one sentence to remember next time>
```

---

### 2026-12-02 – `tsc --noEmit` fails on a fresh checkout: `LayoutProps` not found

- **Phase:** implementation
- **Task:** T01
- **Problem:** `bun run typecheck` failed with `app/layout.tsx(20,50): error TS2304: Cannot find name 'LayoutProps'.` Lint, tests and build all passed.
- **Cause:** Next.js 16 generates global route types such as `LayoutProps` into `.next/types`. That folder is gitignored, so it doesn't exist until `next dev`, `next build` or `next typegen` has run. CI starts from a clean checkout, so it would hit the same error.
- **Solution:** Changed the script to `"typecheck": "next typegen && tsc --noEmit"`. Verified by deleting `.next/` and running `bun run typecheck`, which then passed.
- **Lesson:** With Next.js 16, typecheck must generate route types first; plain `tsc` is not enough on a clean checkout.

### 2026-12-02 – MSW 3 renamed `onUnhandledRequest`

- **Phase:** implementation
- **Task:** T01
- **Problem:** The planned `server.listen({ onUnhandledRequest: "error" })` doesn't exist in MSW 3.0.8. The installed versions (Vitest 5.1.2, MSW 3.0.8, jest-dom 8.0.0) were newer than the examples the setup was based on.
- **Cause:** MSW 3 replaced the option with `onUnhandledFrame`, which covers HTTP, WebSocket and SSE.
- **Solution:** Used `server.listen({ onUnhandledFrame: "error" })` in `vitest.setup.ts`. Verified with a throwaway test that fetched `https://api.example.invalid/x`: it failed with `[MSW] Error: intercepted a request without a matching request handler`. The test was then deleted.
- **Lesson:** Check the installed package's type definitions instead of relying on remembered APIs.

### 2026-12-02 – create-next-app 16.4 output differs from older templates

- **Phase:** implementation
- **Task:** T01
- **Problem:** `create-next-app` refuses a non-empty folder, and the repo already had `CLAUDE.md`, `.claude/` and `docs/`. The generated app also differed from older templates: Tailwind runs through the `@tailwindcss/turbopack` loader in `next.config.ts` instead of PostCSS, `cacheComponents` and `partialPrefetching` are on by default, and an `AGENTS.md` is generated.
- **Cause:** The repo was set up before the code. The other changes are new Next.js 16.4 defaults.
- **Solution:** Generated the app in a temporary folder and copied it in with `rsync --ignore-existing`, so no existing file was overwritten. The new defaults were kept. `AGENTS.md` is kept too, because `next dev` re-creates its managed block if it is removed; it only edits `AGENTS.md`, never `CLAUDE.md`.
- **Lesson:** Scaffold in an empty folder and copy in when the repo already has docs.
