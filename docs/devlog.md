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

### 2026-12-03 – `generateObject` is deprecated in the AI SDK

- **Phase:** implementation
- **Task:** T05
- **Problem:** The plan (research, T05) was to call `generateObject` from the AI SDK. The installed version is `ai` 7.0.188 with `@ai-sdk/groq` 4.0.90, and the SDK's 6.0 migration guide says: "`generateObject` and `streamObject` have been deprecated … They will be removed in a future version. Use `generateText` and `streamText` with an `output` setting instead." AI SDK 7 also renamed the `system` option to `instructions`.
- **Cause:** The research was based on AI SDK 5 documentation. The API changed in version 6.
- **Solution:** `pickMovie` uses `generateText({ output: Output.object({ schema }) })` with the same Zod schema, and `instructions` for the system prompt. Invalid output still throws `NoObjectGeneratedError`, so the retry-and-fallback logic is unchanged. The T05 text in `docs/tasks.md` and the four mentions in `docs/research.md` were updated. Verified with 18 MSW tests against Groq's chat completions endpoint.
- **Lesson:** Check the installed library's own docs and migration guides (in `node_modules`) before following an API named in planning documents.

### 2026-12-03 – `llama-3.3-70b-versatile` not available on Groq

- **Phase:** implementation
- **Task:** T05
- **Problem:** The model comparison in `scripts/compare-models.ts` failed for every Llama run with "The model `llama-3.3-70b-versatile` does not exist or you do not have access to it." `openai/gpt-oss-120b` worked in the same run.
- **Cause:** Groq does not serve this model to this account, although the research and the `@ai-sdk/groq` model list both name it. Whether it was retired or never available to the account is not known. The SDK's model list is not a reliable check of what is live.
- **Solution:** Chose `openai/gpt-oss-120b` without a head-to-head comparison: 3 of 3 valid first answers, 820–1,414 ms (ADR 0005). Removed Llama from the script; other models can be added to its `MODELS` list to compare later.
- **Lesson:** Check which models the provider serves right now (the Groq console) before planning a comparison around a specific model.

### 2026-12-16 – cloud-init creates users before packages are installed

- **Phase:** implementation
- **Task:** T08
- **Problem:** The `deploy` user in `infra/cloud-init/user-data.yaml` must be in the `docker` group, but the `docker` group is only created when the `docker.io` package is installed.
- **Cause:** cloud-init runs the `users` module before the `packages` module, so the group would not exist yet when the user is created.
- **Solution:** Declared `groups: [docker]` at the top level of the cloud-config, so cloud-init creates the group first. The `docker.io` package reuses a group that already exists. Not yet tested on a real instance; check `id deploy` on the server in T09.
- **Lesson:** Check the order of cloud-init modules when one step depends on what another step creates.

### 2026-12-16 – Correction: the docker group is added in `runcmd` instead

- **Phase:** implementation
- **Task:** T08
- **Problem:** The reviewer found that the fix in the previous entry could break the Docker install. cloud-init's `groups:` runs a plain `groupadd docker`, which creates a normal group (GID 1000 or higher). The `docker.io` package later runs `addgroup --system docker`, and some `adduser` versions fail on an existing non-system group, which would stop the install. The previous entry's cause was also not quite right: recent cloud-init creates a missing group listed under a user anyway.
- **Cause:** Creating the group outside the package that owns it.
- **Solution:** Removed `groups:` from the cloud-config. `runcmd` runs after packages are installed, so it now runs `usermod -aG docker deploy` once the package has created the group itself. Still to check on the real server in T09: `id deploy` lists `docker`.
- **Lesson:** Let the package that owns a system group create it, and add users to it afterwards.

### 2026-12-16 – The Bash guard hook blocks text that only mentions a blocked command

- **Phase:** implementation
- **Task:** T11a
- **Problem:** Two commands that only wrote text were blocked. A Python script that edited `docs/tasks.md` was blocked with "Blocked: terraform apply/destroy is run by Alex only." It ran no Terraform; it wrote the words "terraform apply" into the T09 text. A heredoc that appended this entry was blocked with "commands may not touch .env files", because the text mentioned `.env`.
- **Cause:** `.claude/hooks/guard-bash.sh` matches patterns anywhere in the command string, so it cannot tell running a command from writing its name.
- **Solution:** Made the same edits with the Edit tool, which the Bash hook does not check. The hook was not changed or worked around.
- **Lesson:** Edit documentation with the file tools, not with shell scripts. A guard that matches plain text gives false positives, but blocking too much is the safe direction for these rules.

### 2026-12-16 – Races between staging and production deploys on one server

- **Phase:** implementation
- **Task:** T11b
- **Problem:** The reviewer found three ways that deploys running at the same time could break each other. Pushes to `develop` and `main` deploy in separate concurrency groups, so both can run at once.
  1. A production deploy copied `deploy.sh` and `docker-compose.yml` onto the server while a staging deploy was running that same `deploy.sh`. Bash reads a script as it runs, so staging could run a mix of old and new code.
  2. Both deploys logged in to GHCR as the same `deploy` user. The first one to finish ran `docker logout` and could make the other one's image pull fail.
  3. A GitHub concurrency group allows only one waiting run, and a newer run replaces it, even with `cancel-in-progress: false`. With CI in a shared group per branch, the middle one of three quick pushes would never run CI or gitleaks.
- **Cause:** Two environments share one server, one user and one set of deploy files. A single concurrency group for both branches was no fix either, because a newer `develop` run would replace a waiting `main` run.
- **Solution:**
  1. The file copy now runs on the server under `deploy.sh`'s `flock`. `deploy.sh` and the compose file are replaced with a new file plus `mv`. The Caddyfile is still copied onto the old file, because Caddy's single-file mount follows the inode.
  2. Each deploy logs in with its own temporary `DOCKER_CONFIG` folder, which is deleted afterwards.
  3. CI runs for pushes get a group per run ID.

  Checked by running the copy and login scripts locally with stand-ins for `ssh` and `scp`. Nothing has run on GitHub yet; the first real run is T12.

- **Lesson:** On a shared server, list everything the two environments share (files, users, credentials, locks) and check what happens when both deploy at the same time.

### 2026-12-16 – GitHub OIDC uses the immutable subject format

- **Phase:** implementation
- **Task:** T12
- **Problem:** The first staging deploy failed in `aws-actions/configure-aws-credentials` with "Could not assume role with OIDC: Not authorized to perform sts:AssumeRoleWithWebIdentity". CI and the image build had passed.
- **Cause:** The role's trust policy expected the subject `repo:alexander-friberg/movie-picker:ref:refs/heads/develop`. This repository sends GitHub's immutable subject, which adds the numeric owner and repository IDs: `repo:alexander-friberg@293920356/movie-picker@1481882067:ref:refs/heads/develop`. `gh api repos/alexander-friberg/movie-picker/actions/oidc/customization/sub` shows `"use_immutable_subject": true` and the prefix.
- **Solution:** Replaced the `github_repo` variable with `github_subject_prefix`, which holds the immutable prefix, and used it for both branches in the trust policy. `terraform plan` shows one in-place change to the role. The immutable format was kept, because a deleted and re-created repository with the same name can't use the role. Not yet confirmed: the change still has to be applied and the deploy re-run.
- **Lesson:** Check the provider's actual token format (here the `sub` claim) before writing a trust policy from examples.

### 2026-12-16 – Confirmed: first deploys to staging and production

- **Phase:** implementation
- **Task:** T12
- **Problem:** The previous entry's fix was not yet confirmed by a deploy.
- **Cause:** –
- **Solution:** After `terraform apply` updated the role, the deploy runs for `develop` and `main` both passed. `/api/health` on port 80 (production) and port 8080 (staging) both answer `{"status":"ok","version":"ee3e738af649096dc2d89407ada63c537281b5cf"}`, the same version, so production runs the image built and tested on staging. The pages and their CSS, JavaScript and font files answer 200.
- **Lesson:** –

### 2026-12-16 – The format hook turned a `let` into a `const` between edits

- **Phase:** implementation
- **Task:** T15
- **Problem:** `bun run typecheck` failed with "TS2588: Cannot assign to 'memoryOnly' because it is a constant" in `lib/tonight-list.ts`. The file had been written with `let memoryOnly = false;`.
- **Cause:** `.claude/hooks/format.sh` runs `eslint --fix` after every edit. The variable was declared in one edit and only reassigned in the next, so between the two edits ESLint's `prefer-const` rule saw a `let` that was never reassigned and changed it to `const`.
- **Solution:** Changed it back to `let`. Lint and typecheck pass.
- **Lesson:** With an auto-fixing hook, make an edit that declares a variable and the edit that reassigns it in one step, or check the file after a series of edits.

### 2026-12-16 – A route test for Groq 500 timed out after 5 s

- **Phase:** implementation
- **Task:** T16
- **Problem:** The test "answers 502 when Groq fails" failed with "TestTimeoutError: Test timed out in 5000ms".
- **Cause:** `pickMovie` calls `generateText` with `maxRetries: 2`. The AI SDK retries a 500 with exponential backoff (about 2 s, then 4 s), so the mocked failure took about 6 s before the route could answer.
- **Solution:** The mocked 500 response sends a `retry-after-ms: 1` header, as the 429 tests already did. The SDK honours it, so the retries run at once. The route itself is unchanged: in production the backoff is wanted, and the 25 s timeout still caps the wait.
- **Lesson:** Any mocked Groq error that the SDK retries needs `retry-after-ms` in tests, not only 429s.

### 2026-12-16 – Next.js keeps visited pages mounted but hidden

- **Phase:** implementation
- **Task:** T17
- **Problem:** The reviewer found that pressing Back after "New list" would show `/result` as an empty page instead of going to the pick screen. Similar old state could show on the pick screen after coming back from `/result` (the button stuck on "Picking…", an old error message).
- **Cause:** With `cacheComponents: true`, Next.js 16 wraps recent routes in React `<Activity>`: a page you leave is hidden, not unmounted, and its state and refs survive. `/result` kept a `leaving` flag set to `true`, so its "nothing saved → go to /" redirect was skipped when Back showed it again. Hiding a page does run its effect cleanups, and showing it runs the effects again.
- **Solution:** State that must not survive a hide is reset in an effect cleanup (the `leaving` flag in `PickResult`; `picking` and the error in `PickButton`). Tests render the components inside `<Activity>`, switch it to hidden and back, and check the result. Removing either reset makes those tests fail.
- **Lesson:** With `cacheComponents`, "leaving a page" no longer means unmount. Any state that describes a moment (loading, leaving, an error) needs a reset when the page is hidden.

### 2026-12-17 – Next.js 16 error files get `retry`, not `reset`

- **Phase:** implementation
- **Task:** T18
- **Problem:** The T18 plan had `app/error.tsx` calling `reset()` with `error: Error & { digest?: string }`, as in older Next.js guides. Separately, the format hook stopped the "Back to the list" link in the crash screen with "Do not use an `<a>` element to navigate to `/`. Use `<Link />` from `next/link` instead" (`@next/next/no-html-link-for-pages`).
- **Cause:** The docs bundled with Next.js 16.4 (`node_modules/next/dist/docs/.../error.md`) say error components get `retry()`, which fetches and renders the segment again, and `error: unknown`, because a Client Component can throw any value. `reset()` still exists, but only clears the error state without fetching again. The plain `<a>` was meant to force a full page load in case the root layout had crashed, but the project's ESLint config forbids it.
- **Solution:** `app/error.tsx` and `app/global-error.tsx` take `{ error: unknown; retry }` and pass both to a shared `CrashScreen`. The back link uses `next/link`. Lint, typecheck, tests and `bun run build` pass.
- **Lesson:** For Next.js file conventions, read the docs in `node_modules/next/dist/docs` for the installed version, not memory or older guides.

### 2026-12-17 – Two buttons in a row don't fit on a 375 px screen

- **Phase:** implementation
- **Task:** T19
- **Problem:** Reading the code for a 375 px screen (311 px of content after the 32 px side padding) showed two layout faults. "Change the list" and "New list" on `/result` need about 340 px side by side, so "New list" wrapped onto its own line at its own width (the T18 crash screen had the same problem). In the suggestion list, a long title with no spaces could push "Add" or "On the list" out of the row, because the title had no `min-w-0`.
- **Cause:** The approved screenshots are desktop-only, so the narrow layout had never been designed. A flex item doesn't shrink below its longest word unless it has `min-w-0`.
- **Solution:** Below the `wide` breakpoint (880 px) the button pairs on `/result` and the crash screen stack at full width; desktop is unchanged. The suggestion title got `min-w-0 break-words`. Alex checked both pages at 375 × 667 and with the keyboard only (tab order, autocomplete keys, focus after remove and after a pick, visible focus ring), and everything passed.
- **Lesson:** When the design only shows desktop, check every row of side-by-side buttons against 311 px.

### 2026-12-17 – Rollback test: staging refuses a broken health check

- **Phase:** completion
- **Task:** T20
- **Problem:** The pipeline had to show that it refuses an image whose health check fails on the server, not only one that fails CI. Before the test, staging answered `ok` on `8dad264` and production `ok` on `ee3e738`. (`739bcaa`, a docs commit, was pushed together with the test commit, so only the test commit was deployed.)
- **Cause:** Planned: commit `4318f68` broke `/api/health` on purpose. It answered 503 `{"status":"broken"}`, and its route test was changed to match, so CI passed and the fault only showed at deploy time.
- **Solution:** In run 50040499493, CI (39 s) and the image build (1 m 0 s) passed. "Deploy staging" started the container at 11:20:13Z; at 11:21:14Z, after `deploy.sh`'s 60 s wait, it printed "Health check failed for staging on 4318f68…" with the container's last log lines and exited 1, which failed the job. "Close SSH" and "Remove the SSH key" still ran. (The public production check is skipped on every staging deploy.) Staging then answered 503 `broken` on `4318f68`, because by design (T11a) only production restarts the previous tag. Production stayed `ok` on `ee3e738`. The revert `dcfd131` deployed green in run 50041434049 (deploy job 29 s), and staging answered `ok` on `dcfd131` again. The production rollback was tested locally in T11a, not on the server.
- **Lesson:** A failed staging deploy leaves staging broken until the next good deploy. The `main` deploy does not check staging's health, so don't merge `develop` into `main` while staging is red.

### 2026-12-17 – The Bash guard hook blocks commands that mention `process.env`

- **Phase:** completion
- **Task:** T20
- **Problem:** Two shell commands were blocked with "Blocked: commands may not touch .env files. Ask Alex for the value.": one wrote `app/api/health/route.ts` with a heredoc, the other appended this devlog entry.
- **Cause:** `.claude/hooks/guard-bash.sh` matches the text `.env` anywhere in the command, and both commands contained `process.env`. No `.env` file was involved.
- **Solution:** The files were written with the Write and Edit tools instead. The hook was not changed; making it match only `.env` file paths is left for Alex to decide.
- **Lesson:** Write text that mentions `process.env` with the file tools, not with shell heredocs.

### 2026-12-17 – GitHub masks a common word in the deploy logs

- **Phase:** completion
- **Task:** T20
- **Problem:** In the deploy job log, one step name shows `***` in place of an ordinary word.
- **Cause:** The `DEPLOY_USER` secret holds a common word, and GitHub masks every occurrence of a secret's value in logs, step names included.
- **Solution:** None yet; it is only cosmetic. A user name is not secret, so `DEPLOY_USER` could be a repository variable instead.
- **Lesson:** A secret whose value is a common word hides that word everywhere in the logs.

### 2026-12-17 – The new domain did not resolve right after registration

- **Phase:** completion
- **Task:** T21b
- **Problem:** After `movienightpicker.watch` was bought at Porkbun, the Cloudflare and Google DNS-over-HTTPS resolvers answered NXDOMAIN for it. Two record mistakes also came up. At the first check, Porkbun had only the bare-domain A record, so `www` did not resolve. Then the bare-domain record was changed into a `*` record, instead of a second record being added, so the bare domain had no A record.
- **Cause:** RDAP showed the domain registered at 12:12:49Z with Porkbun's four nameservers. But the `.watch` registry's nameserver (`v0n0.nic.watch`) did not yet delegate the domain to them, so every resolver got NXDOMAIN. `dig` is not installed here, so the registry's and Porkbun's nameservers were queried directly with a small Python script.
- **Solution:** Porkbun now has two A records to `56.228.152.116`, TTL 600: an empty host (the bare domain) and `*`. There is no AAAA record. On a later check the registry delegated the domain, and Cloudflare's resolver answered `56.228.152.116`. `terraform plan` showed 1 to add, 0 to change, 0 to destroy (the 443 rule). After Alex's `terraform apply`, port 443 accepted connections from outside.

  The production deploy (run 50055153348) passed, including the new public HTTPS check. Checks with `curl --resolve` then showed:
  - `https://movienightpicker.watch/api/health` answers 200 `ok`, with a Let's Encrypt certificate valid until 2027-03-17.
  - `www` has its own certificate and redirects with 301 to the bare domain.
  - HTTP on the domain redirects with 308 to HTTPS.
  - The IP over HTTP and staging on `:8080` still answer `ok`.
  - There is no `Alt-Svc` header (HTTP/3 is off).

  Still open: Alex's machine, which resolves through Tailscale MagicDNS (`100.100.100.100`), still could not resolve the domain after Cloudflare and Google could. The likely cause is a cached NXDOMAIN answer: the registry's negative answer carries a 3600 s TTL.

- **Lesson:** Check the registry's own nameserver before blaming the DNS records. A newly registered domain can take a while to appear there, and asking too early can leave "no such domain" cached for up to an hour.

### 2026-12-17 – User test on production: one tester, no problems found

- **Phase:** completion
- **Task:** T23
- **Problem:** T23 planned a test by friends on real phones against production. The test was done by Alex alone, so it covers one person and two browsers, not a group.
- **Cause:** –
- **Solution:** Alex tested `https://movienightpicker.watch` in Zen and in Firefox on a mobile phone, on both mobile data and Wi-Fi. Asked about each flow (searching, adding and removing movies, picking, "Change the list", "New list", Back and reload), Alex answered that he tried it all and nothing was out of order, so no bug tasks were added. By then the cached "no such domain" answer from the previous entry had expired, and the site opened in Alex's own browser too.
- **Lesson:** –

### 2026-12-17 – A domain-only Caddyfile would have broken the deploy health check

- **Phase:** completion
- **Task:** T21b
- **Problem:** Found while planning T21b, before any deploy. `deploy.sh` checks production through Caddy at `http://127.0.0.1:80/api/health`. Replacing the `:80` site with only the `movienightpicker.watch` site would mean that request (host `127.0.0.1`) no longer reaches the app, so every production deploy would fail its health check and roll back.
- **Cause:** A Caddy site with a hostname only serves requests for that hostname. Caddy's automatic HTTPS also adds an HTTP-to-HTTPS redirect for the domain on port 80.
- **Solution:** The Caddyfile keeps a catch-all `http://` site that proxies any other host to production, next to the HTTPS domain. Checked locally before the deploy: the same Caddyfile, with `local_certs` added and stand-in containers for the apps, answered:
  - `http://127.0.0.1` with 200 from production
  - the domain over HTTP with a 308 redirect to HTTPS, keeping the path and query
  - the domain over HTTPS with 200
  - `www` with a 301 redirect to the bare domain
  - `:8080` with staging

  `caddy adapt` showed the routes in the expected order. The production deploy then passed both the on-server check and the public HTTPS check.

- **Lesson:** Before changing the reverse proxy's site addresses, list every client that reaches it by IP, including the deploy's own health check.
