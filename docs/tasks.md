# Tasks

The backlog for Movie Picker, in order. `/next-task` takes the first unticked task whose dependencies are all ticked. Tasks marked **[Alex]** are done by hand (accounts, secrets, AWS changes); Claude Code skips them and reminds Alex when one blocks the next task.

Each task should fit in one sitting and one commit. If a task turns out bigger, split it here before starting.

## Phase 1 – Setup and proof of concept

- [x] **T01 – Scaffold the Next.js app**
  - Depends on: –
  - Next.js (App Router, TypeScript strict, Tailwind) created with Bun; ESLint and Prettier configured; Vitest + Testing Library + MSW installed.
  - `package.json` scripts: `dev`, `build`, `start`, `lint`, `typecheck` (`next typegen && tsc --noEmit`), `test` (`vitest run`), `format`.
  - `.gitignore` covers `.env*` (but not `.env.example`), `.next/`, `node_modules/`, `.terraform/`, `*.tfstate*`.
  - `.env.example` lists `TMDB_API_KEY` and `GROQ_API_KEY` with empty values.
  - Done when: `bun run lint`, `typecheck`, `test` (one placeholder test) and `build` all pass.

- [x] **T02 – [Alex] API keys**
  - Depends on: T01
  - Create TMDB and Groq accounts; put both keys in `.env.local`. Claude never reads this file.

- [x] **T03 – Design tokens and layout shell**
  - Depends on: T01
  - Tokens, font and copy from `.claude/rules/ui.md` set up in `app/globals.css` and the root layout.
  - Header ("Movie Picker") and footer (TMDB attribution) shared by both pages; `/` and `/result` exist with the headline and placeholders.
  - Done when: the empty pages match the spacing, colours and type of the screenshots.

- [x] **T04 – TMDB client**
  - Depends on: T01
  - `lib/tmdb` (server-only): `searchMovies(query)` returning id, title, year, genres, overview, poster path, rating; Zod-validated.
  - Tests with MSW for a normal result, an empty result and a TMDB error.

- [x] **T05 – AI proof of concept in `lib/ai`**
  - Depends on: T01, T02
  - `pickMovie(list)` using `generateText` with `Output.object` from the AI SDK (`generateObject` is deprecated since AI SDK 6) with `@ai-sdk/groq` and a Zod schema `{ movieId, reason }`.
  - The returned ID is checked against the list; retry once; fall back to the highest-rated movie.
  - Tests cover the four cases in `.claude/rules/testing.md`.
  - A short script Alex can run by hand to compare Groq models on the same list (`scripts/compare-models.ts`). Record the choice with `/adr`. (Planned against `llama-3.3-70b-versatile`, which Groq does not serve to this account; `openai/gpt-oss-120b` was chosen, see ADR 0005.)

## Phase 2 – Infrastructure and pipeline ("hello world" to production)

- [x] **T06 – Health endpoint and Dockerfile**
  - Depends on: T01
  - `/api/health` returns `{ status: "ok", version: <commit sha or "dev"> }`.
  - `next.config` uses `output: "standalone"`. Multi-stage Dockerfile: install and build with Bun, run the standalone server with a small Node runtime image as a non-root user on port 3000.
  - Done when: `docker build` works locally and `curl localhost:3000/api/health` answers inside the running container.

- [x] **T07 – Compose and Caddy**
  - Depends on: T06
  - `deploy/docker-compose.yml` with the app and Caddy, `restart: unless-stopped`, env from a server-side file outside the repo.
  - `deploy/Caddyfile`: HTTP only for now (no domain). Site addresses are ports (`:80` for production, `:8080` for staging), not hostnames, so the site answers on both the Elastic IP and the EC2 public DNS name. Each port proxies to its own app container.
  - Done when: `docker compose config` validates and the stack runs locally.

- [x] **T08 – Terraform and cloud-init**
  - Depends on: –
  - `infra/terraform/`: AWS provider with `region` and `profile` as variables; EC2 instance (Ubuntu LTS), security group (80 open, 8080 and 22 only from `my_ip`), Elastic IP, key pair from an existing public key; outputs the public IP.
  - `infra/cloud-init/user-data.yaml`: installs Docker and the Compose plugin, creates a `deploy` user and `/srv/movie-picker`.
  - State is local and gitignored. Claude only runs `fmt`, `validate` and, with permission, `plan`.
  - Done when: `terraform validate` passes and the plan shows the expected resources.

- [x] **T09 – [Alex] Create the server**
  - Depends on: T08
  - Generate the CI deploy key (`ssh-keygen -t ed25519 -f ~/.ssh/movie-picker-deploy`) before `terraform apply`.
  - Run `terraform apply`; add a budget alert in AWS Budgets; copy the production and staging env files to `/srv/movie-picker/` on the server (owned by `deploy`, mode 0600, with `sudo install`).
  - Save the server's host key for `DEPLOY_KNOWN_HOSTS`: `ssh-keyscan -t ed25519 <elastic-ip>`, run from my own machine.

- [x] **T10 – CI workflow**
  - Depends on: T01
  - `.github/workflows/ci.yml` on pull requests and pushes: install with Bun, lint, typecheck, test, build, and a gitleaks scan.

- [x] **T11a – Server deploy script**
  - Depends on: T06, T07
  - `deploy/deploy.sh staging|production <tag>`: starts that environment's container with the new tag, then checks `/api/health` through Caddy (status `ok` and the image's own version) for up to 60 s.
  - The last healthy tag of each environment is kept in `/srv/movie-picker/<env>.tag`, because Compose needs both tags on every command.
  - Production: if the health check fails, restart the previous tag and exit with an error. Staging: exit with an error.
  - Done when: tested locally against the Compose stack: a good deploy, a broken image that rolls production back, and a broken staging deploy.

- [x] **T11b – Deploy workflow**
  - Depends on: T08, T10, T11a
  - `.github/workflows/deploy.yml` on push to `develop` and `main`. CI (`ci.yml`, called as a reusable workflow) must pass first.
  - `develop`: build the image, tag it with the commit SHA and `tree-<tree hash>`, push to GHCR, deploy to staging.
  - `main`: find the image by the commit's tree hash and add the `main` SHA as a tag without rebuilding (the same image as staging), then deploy to production. No matching image means it never ran on staging: fail.
  - SSH access: Terraform adds a GitHub OIDC role that may only add and remove rules on the server's security group. The workflow opens port 22 to the runner's IP during the deploy and always closes it.
  - The workflow logs in to GHCR on the server with `GITHUB_TOKEN` for the pull and runs `deploy.sh`. `docker-compose.yml`, `Caddyfile` and `deploy.sh` are shared by both environments, so only production deploys copy them to the server (staging only when they are missing).
  - Secrets used: `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`; variables `AWS_DEPLOY_ROLE_ARN` and `DEPLOY_SECURITY_GROUP_ID` (both `terraform output`; GHCR uses `GITHUB_TOKEN`).

- [x] **T12 – [Alex] GitHub setup and first deploy**
  - Depends on: T09, T11b
  - Add the Actions secrets and variables, protect `main` (required check: `checks` from CI), create `develop`, merge, and confirm production (`http://<elastic-ip>` or the EC2 public DNS name) and staging (same address, port 8080) both answer.
  - On the server, check `docker compose version` supports `up --pull missing` (deploy.sh needs it).
  - `DEPLOY_HOST` must be the Elastic IP, the same address the `DEPLOY_KNOWN_HOSTS` line was scanned with; the DNS name would fail the host key check.
  - The first deploy is the first real test of T11b: log any fixes in the devlog. If the first "Open SSH" fails with AccessDenied naming `security-group-rule`, the IAM policy also needs that resource type.

## Phase 3 – Core features

- [x] **T13 – `/api/search`**
  - Depends on: T04
  - Validates the query (2–100 characters), calls `searchMovies`, returns at most 6 results. Errors return a clear status and message.
  - Rate limited per IP (30 searches per 10 s, in memory, `lib/rate-limit.ts`); over the limit answers 429 with `Retry-After`. T16 reuses the limiter for `/api/pick`.
  - Movies with a 0 rating (nobody has voted) are put after the rest before the 6 are taken (added in T14).

- [x] **T14 – Search box with autocomplete**
  - Depends on: T03, T13
  - Debounced (~300 ms) search; suggestion list with Add / "On the list"; keyboard support (arrows, Enter, Escape); matches the pick-screen screenshot.

- [x] **T15 – Tonight's list**
  - Depends on: T03
  - Add and remove movies, numbered rows, "N of 10" counter, max 10, stored in `sessionStorage` and restored on reload; empty state.

- [x] **T16 – `/api/pick`**
  - Depends on: T05
  - Validates 2–10 movies, calls `pickMovie`, returns the chosen movie and reason. Basic per-IP rate limit (in memory).

- [x] **T17 – Pick button and answer page**
  - Depends on: T14, T15, T16
  - "Pick for us" disabled below two movies, loading state while waiting, then `/result` shows the poster, title, year, genres, "Why", "Also on the list", and the two buttons, as in the answer-screen screenshot. "Change the list" keeps the list; "New list" clears it.

## Phase 4 – Polish and robustness

- [x] **T18 – Error states**
  - Depends on: T17
  - Friendly messages for TMDB down, Groq rate-limited, and network errors; nothing crashes to a blank page.

- [x] **T19 – Mobile and accessibility pass**
  - Depends on: T17
  - Check both pages at 375 px wide and with keyboard only; fix what fails the UI rules.

- [x] **T20 – Rollback test**
  - Depends on: T12
  - Deploy a deliberately broken health check to staging and confirm the workflow refuses it; document the result in the devlog.

- [ ] **T21 – Optional: HTTPS on the IP address**
  - Depends on: T12
  - Let's Encrypt issues short-lived (6-day) certificates for IP addresses. Try Caddy with the `shortlived` ACME profile for the Elastic IP; keep HTTP if it doesn't work, and log what happened.
  - Replaced by T21b: Alex bought a domain.

- [ ] **T21b – Domain and HTTPS**
  - Depends on: T12
  - [Alex] Register `movienightpicker.watch` at Porkbun; DNS A records for the domain and `*` point to the Elastic IP.
  - `deploy/Caddyfile`: production on `movienightpicker.watch` with Caddy's automatic HTTPS; `www` redirects to it; a catch-all `http://` site keeps the IP (and `deploy.sh`'s on-server check) working; staging stays on `:8080`, HTTP only. HTTP/3 off.
  - Compose maps 443; Terraform opens 443/tcp. [Alex] `terraform apply`.
  - The deploy workflow's public check uses `https://movienightpicker.watch/api/health`.
  - Done when: the routes are tested locally (Caddy with `local_certs`), and after the next production deploy the domain answers over HTTPS with a valid certificate.

- [ ] **T22 – Optional: where to stream in Sweden**
  - Depends on: T17
  - Show the picked movie's streaming services in Sweden from TMDB watch providers.

## Phase 5 – Testing, documentation and video

- [ ] **T23 – Full test with real users**
  - Depends on: T19
  - [Alex] Test with friends on real phones against production; Claude logs what they found and fixes bugs as new tasks.

- [ ] **T24 – Report phases**
  - Depends on: T23
  - Use `/write-phase` for implementation, completion, problems and conclusion; Alex fills in every `[TODO: Alex]`.

- [ ] **T25 – [Alex] Demo video**
  - Depends on: T24
  - Record the English demo video.
