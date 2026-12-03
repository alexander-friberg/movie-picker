# Movie Picker

A one-page web app for groups who can't agree on a movie. People search TMDB with autocomplete, add movies to a shared list, and press "Pick for us". An AI (Groq, through the Vercel AI SDK) picks the one movie from the list that suits the group best and explains why.

School assignment: a GenAI app deployed to AWS. All code, comments, docs and commit messages are in **English**.

Background, decisions and the plan: `docs/research.md`. Backlog: `docs/tasks.md`.

## Stack

- TypeScript (strict), Next.js App Router, React, Tailwind CSS
- Vercel AI SDK (`ai`, `@ai-sdk/groq`) with Zod schemas
- TMDB API for movie search and details
- No database: the list lives in the browser's `sessionStorage`
- Vitest + MSW for tests, ESLint + Prettier, gitleaks in CI
- Docker (Next.js `output: "standalone"`), Docker Compose, Caddy
- Terraform + cloud-init on AWS EC2, GitHub Actions + GHCR

## Commands

Bun is the package manager and script runner.

```bash
bun install            # install dependencies
bun run dev            # dev server on http://localhost:3000
bun run lint           # ESLint
bun run typecheck      # tsc --noEmit
bun run test           # Vitest (single run)
bun run build          # production build
```

`bun test` runs Bun's own test runner, not Vitest. Always use `bun run test`.

## Project layout

```
app/                   # routes: / (pick screen), /result (answer screen), /api/search, /api/pick, /api/health
components/            # UI components
lib/ai/                # the ONLY place that talks to the AI provider; prompts live here
lib/tmdb/              # TMDB client (server-only)
lib/schemas/           # Zod schemas shared by API routes and lib/
infra/terraform/       # EC2, security group, Elastic IP
infra/cloud-init/      # boot script: installs Docker
deploy/                # docker-compose.yml, Caddyfile
docs/                  # research, tasks, devlog, decisions, report phases
```

## Architecture rules

1. **AI calls only go through `lib/ai`.** The rest of the app only knows `pickMovie(list) → { movieId, reason }`. No provider SDK imports anywhere else.
2. **TMDB is the source of truth.** The AI's `movieId` must be one of the IDs in the list it was given. Reject anything else; retry once, then fall back to the highest-rated movie on the list.
3. **Secrets stay on the server.** TMDB and Groq keys are read only in server code (route handlers, `lib/`). Never use the `NEXT_PUBLIC_` prefix for secrets. Mark server modules with `import "server-only"`.
4. **Validate at every boundary with Zod:** AI output, TMDB responses, request bodies.
5. **The list is capped at 10 movies**, and `/api/search` needs at least 2 characters. Keep prompts compact: id, title, year, genres, a shortened overview.
6. TypeScript strict mode. No `any`, no `@ts-ignore`, no non-null assertions to silence errors.
7. Server Components by default; `"use client"` only where state or events need it.
8. Keep it small. No new abstraction, library or pattern unless the current task needs it.

## Definition of done (every task)

- `bun run lint`, `bun run typecheck` and `bun run test` all pass.
- New logic has tests. External APIs are mocked with MSW, never called from tests.
- The task's acceptance criteria in `docs/tasks.md` are met, and its box is ticked.
- Any problem hit along the way is logged in `docs/devlog.md` (use `/log-problem`).
- Changes are staged with `git add`, and a Conventional Commit message is suggested.
- The `reviewer` agent has reviewed the staged diff before handing off, and its findings are fixed or reported.

## Working agreement

- Work on one task from `docs/tasks.md` at a time (`/next-task`). Show a short plan and wait for my OK before writing code.
- **Never commit, push, merge or rebase.** Stage only. I review and write every commit myself.
- **Never read, print or edit `.env*` files**, Terraform state, or SSH keys. Ask me if you need a value.
- **Never run `terraform apply` or `terraform destroy`.** `fmt`, `validate` and `plan` are fine.
- Ask before adding or removing a dependency, and say why it's needed.
- Don't call external websites except the TMDB and Groq APIs during manual testing that I ask for.
- If something in this file or `docs/research.md` seems wrong or blocks the task, stop and say so instead of working around it.
- Record bigger decisions with `/adr`.
