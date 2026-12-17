# Implementation

This phase covers tasks T01–T19 in `docs/tasks.md`: from an empty repository to a working app that runs in production. The rollback test (T20) and the move to a domain with HTTPS (T21b) belong to the completion phase.

## How the work started

The repository had the plan before it had code. `docs/research.md` holds the background and the technology choices, `docs/tasks.md` the backlog in five phases, and `CLAUDE.md` the rules for Claude Code: AI calls only in `lib/ai`, secrets only on the server, Zod validation at every boundary, a list of at most 10 movies, and "never commit, push or merge". The big choices were recorded as decision records in `docs/decisions/`.

Each task followed the same steps:

1. Plan the task and wait for approval.
2. Implement it with tests.
3. Run `bun run lint`, `typecheck` and `test`.
4. Log any problem in `docs/devlog.md`.
5. Stage the changes.
6. Have a separate `reviewer` agent review the staged diff (made mandatory in commit `565494a`).
7. Alex reviewed and committed every change.

The work on the code started on 2026-12-02 (the first devlog entries), and the first commit (`1da24b3`, 2026-12-03) scaffolded the app: Next.js 16.4 with the App Router, strict TypeScript, Tailwind CSS, ESLint, Prettier, Vitest and MSW, with Bun as the package manager.

At the moment, planning and making the next-task skill was the peak of my understanding on how to use AI agentically. It worked great and allowed me to check the diff for each implementation and have a more general understanding of each task.

## How the project is built up

The app is one Next.js project. It serves both the user interface and the server code.

![System design](../images/system-design.png)

- **Pages:** `/` (the pick screen: search and tonight's list) and `/result` (the AI's answer). Server Components are the default; only the parts with state or events are Client Components.
- **API routes:**
  - `/api/search` searches TMDB.
  - `/api/pick` asks the AI to pick a movie.
  - `/api/health` reports the running version for deploys.
- **`lib/ai`:** the only code that talks to the AI provider. The rest of the app only knows `pickMovie(list) → { movieId, reason }`. The provider is Groq, through the Vercel AI SDK (ADR 0001), with the model `openai/gpt-oss-120b` (ADR 0005).
- **`lib/tmdb`:** the server-only TMDB client. TMDB is the source of truth: the AI's answer must be the ID of a movie on the list, or the app retries once and then falls back to the highest-rated movie.
- **`lib/schemas`:** Zod schemas shared by the API routes and `lib/`. They check request bodies, TMDB responses and the AI's output.
- **No database (ADR 0003):** the list lives in the browser's `sessionStorage`, and `/api/pick` receives the whole list with each request.

Deployment is built around one Docker image per commit (ADR 0002):

![Deployment pipeline](../images/deployment-pipeline.png)

- **Building and publishing:** GitHub Actions runs CI (lint, typecheck, tests, build and a gitleaks scan), builds the image and pushes it to GHCR.
- **Staging:** a push to `develop` deploys to staging.
- **Production:** a push to `main` deploys to production with the same image, found by the commit's tree hash, so production only runs an image that was deployed to staging and passed its health check there.
- **The server:** one EC2 instance made with Terraform, and a cloud-init script that installs Docker.
- **On the server:** Docker Compose runs the production app, the staging app and Caddy as the reverse proxy. At the time, production was on port 80, open to everyone, and staging on port 8080, open only to Alex's IP (ADR 0004).
- **Deploy script:** `deploy.sh` checks `/api/health` after every deploy and rolls production back to the previous image if the check fails.

## Which parts were made first

The backlog put "hello world to production" before the features, and the git history follows that order.

1. **The foundations (2026-12-03):**
   - the scaffold (T01)
   - design tokens and the layout shell (T03)
   - the TMDB client (T04)
   - the health endpoint and Dockerfile (T06)
   - a proof of concept for the AI pick (T05)
   - the Compose and Caddy setup (T07)
2. **The infrastructure and pipeline (2026-12-16):**
   - Terraform and cloud-init (T08)
   - the CI workflow (T10)
   - the deploy script (T11a)
   - the deploy workflow (T11b)

   Alex created the server (T09) and set up GitHub (T12). After one fix (see the problems below), the first deploys to staging and production both passed with the same version, `ee3e738`.

3. **The core features, in the same session (2026-12-16):** search API (T13), search box (T14), tonight's list (T15), pick API (T16), and the pick button and answer page (T17).
4. **Polish (2026-12-17):** error states (T18) and a mobile and accessibility pass (T19).

Because the deployment was built first, every commit from T13 to T19 was deployed to staging by the pipeline when it was pushed to `develop`. The GitHub Actions history shows a successful staging deploy for each of them.

## How the features were developed

The approved design is two screenshots, added in the first commit (`1da24b3`). The pages were built to match them, using design tokens defined once in `app/globals.css`.

![Pick screen (approved design)](../images/pick-screen.png)

- **Search (T13, T14):**
  - `/api/search` accepts 2–100 characters and returns at most 6 movies, with unrated movies placed last.
  - It is rate limited to 30 searches per 10 s per IP, and maps TMDB errors to short messages.
  - The search box waits 300 ms after typing stops. It follows the WAI-ARIA combobox pattern: arrow keys, Enter to add, Escape to close.
- **Tonight's list (T15):** numbered rows, a remove button per row, an "N of 10" counter, and an empty state. The list is stored in `sessionStorage`, so it survives a reload.
- **Picking (T16, T17):**
  - `/api/pick` accepts 2–10 movies, calls `pickMovie` with a 25 s timeout, and allows 5 picks per minute per IP.
  - "Pick for us" is disabled below two movies and shows "Picking…" while it waits.
  - The answer page shows the poster, title, year, genres, the AI's reason and the rest of the list. "Change the list" keeps the list; "New list" clears it.

  ![Answer screen (approved design)](../images/answer-screen.png)

- **Error states (T18):**
  - Crash screens (`app/error.tsx`, `app/global-error.tsx`) replace blank pages.
  - Search and pick say when the browser is offline.
  - A failed search can be retried with one button.
  - A poster that fails to load falls back to a "No poster" box.
- **Mobile and accessibility (T19):** the code was checked for a 375 px screen, and two layout faults were fixed. Alex then checked both pages at 375 × 667 and with the keyboard only.

Every feature came with tests. TMDB and Groq were always mocked with MSW, and tests may not reach the network. At the end of T18, `bun run test` ran 167 tests in 19 files.

## Problems and solutions

These come from `docs/devlog.md`, grouped the way the assignment asks.

### Techniques that didn't work as planned

**Problem:** On a clean checkout, `tsc --noEmit` failed with "Cannot find name 'LayoutProps'". Next.js 16 generates its route types into `.next/types`, which is gitignored, so CI would fail the same way.
**Solution:** The typecheck script runs `next typegen && tsc --noEmit`. Verified by deleting `.next/` and running it again.

**Problem:** The test setup used MSW's `onUnhandledRequest` option, which no longer exists in MSW 3.0.8.
**Solution:** Used the new `onUnhandledFrame: "error"`, and checked with a throwaway test that an unmocked request fails.

**Problem:** `create-next-app` refuses a folder that isn't empty, and the repository already had its docs. Next.js 16.4 also generates a different setup from older templates.
**Solution:** Generated the app in a temporary folder and copied it in without overwriting existing files. The new defaults (`cacheComponents`, the Tailwind Turbopack loader) were kept.

**Problem:** The research planned the AI call with `generateObject`, but the installed AI SDK (`ai` 7.0.188) has deprecated it.
**Solution:** `pickMovie` uses `generateText` with `Output.object` and the same Zod schema. The retry-and-fallback logic stayed the same, and the tasks and research were updated.

**Problem:** The model comparison failed for `llama-3.3-70b-versatile`: Groq does not serve it to this account, although the research and the SDK's model list name it.
**Solution:** Chose `openai/gpt-oss-120b`, which gave 3 of 3 valid first answers in 820–1,414 ms (ADR 0005).

**Problem:** The `deploy` user needs the `docker` group, but cloud-init creates users before it installs packages, so the group doesn't exist yet. The first fix (creating the group in cloud-init) could have broken the Docker install.
**Solution:** `runcmd`, which runs after the packages, adds the user to the group that the `docker.io` package created.

**Problem:** The first staging deploy failed with "Not authorized to perform sts:AssumeRoleWithWebIdentity". The repository sends GitHub's immutable OIDC subject, which includes numeric owner and repository IDs, but the role's trust policy expected the short format.
**Solution:** The trust policy uses the immutable subject prefix. After `terraform apply`, the deploys to staging and production both passed.

**Problem:** The plan for the crash screen used `reset()`, as in older Next.js guides.
**Solution:** The docs bundled with Next.js 16.4 say error components get `retry()` and `error: unknown`. The crash screen follows those docs.

### Code that got messy

**Problem:** Staging and production deploy to the same server, and the reviewer found three ways two deploys at once could break each other:

- a production deploy replacing `deploy.sh` while staging ran it
- one deploy's `docker logout` breaking the other's image pull
- a CI run being skipped when three pushes came quickly

**Solution:**

- The file copy runs under `deploy.sh`'s lock. `deploy.sh` and the compose file are replaced atomically; the Caddyfile is copied in place, because Caddy's single-file mount follows the original file.
- Each deploy logs in with its own temporary Docker config.
- CI runs get one concurrency group per run.

**Problem:** The format hook runs `eslint --fix` after every edit. It turned a `let` into a `const` between two edits, and typecheck then failed with "Cannot assign to 'memoryOnly' because it is a constant".
**Solution:** Changed it back. Edits that declare and reassign a variable are now made in one step.

**Problem:** The guard hook that blocks dangerous shell commands also blocked commands that only wrote the words "terraform apply" or ".env" into a document.
**Solution:** Documents are edited with the file tools. The hook was left as it is.

### Features that gave wrong results

**Problem:** After "New list", pressing Back showed `/result` as an empty page. Coming back to the pick screen could also show old state: the button stuck on "Picking…", or an old error message. With `cacheComponents`, Next.js 16 hides a page you leave instead of unmounting it, so its state survives.
**Solution:** State that describes a moment is reset when the page is hidden. Tests render the components inside React `<Activity>`, hide them and show them again.

**Problem:** A route test for a Groq server error timed out after 5 s, because the AI SDK retried with exponential backoff.
**Solution:** The mocked error sends a `retry-after-ms: 1` header, so the retries run at once in tests. In production the backoff is kept.

**Problem:** On a 375 px screen, the two buttons on the answer page didn't fit side by side, and a long title without spaces could push "Add" out of a search result row.
**Solution:** Below 880 px the buttons stack at full width, and long titles can break onto the next line. Desktop is unchanged.
