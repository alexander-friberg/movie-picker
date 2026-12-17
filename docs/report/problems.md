# Problems and solutions

A summary of the major problems in the project, grouped by theme. Each one comes from `docs/devlog.md`, which has the full details: exact error messages, causes and how each fix was checked. The implementation and completion phases describe the same problems within their own phase.

## Libraries newer than the plan

The research was based on older documentation than the versions that were installed. Several planned APIs had changed.

**Problem:** The plan named `generateObject` from the Vercel AI SDK, but the installed version (`ai` 7.0.188) has deprecated it.
**Solution:** `pickMovie` uses `generateText` with `Output.object` and the same Zod schema. The tasks and the research were updated to match.

**Problem:** On a clean checkout, `tsc --noEmit` failed with "Cannot find name 'LayoutProps'". Next.js 16 generates its route types into a gitignored folder.
**Solution:** The typecheck script runs `next typegen` first, so CI and fresh checkouts work.

**Problem:** `create-next-app` refuses a folder that isn't empty, and the repository already had its docs. Next.js 16.4 also generates a different setup from older templates.
**Solution:** Generated the app in a temporary folder and copied it in without overwriting existing files. The new defaults (`cacheComponents`, the Tailwind Turbopack loader) were kept.

**Problem:** MSW 3 renamed the option that makes unmocked requests fail a test (`onUnhandledRequest` became `onUnhandledFrame`).
**Solution:** Used the new option, and checked with a throwaway test that an unmocked request fails.

**Problem:** The crash-screen plan used `reset()`, as in older Next.js guides, but Next.js 16.4 gives error components `retry()` and an `error` of unknown type.
**Solution:** Followed the docs bundled in `node_modules/next`, which match the installed version.

**Problem:** With `cacheComponents`, Next.js 16 hides a page you leave instead of unmounting it. After "New list", Back showed an empty `/result`. The pick button could come back stuck on "Picking…".
**Solution:** State that describes a moment is reset when the page is hidden. Tests hide and show the components inside React `<Activity>` to prove it.

## The AI provider

**Problem:** The model the research planned around, `llama-3.3-70b-versatile`, is not served by Groq to this account, although the SDK's model list names it.
**Solution:** Chose `openai/gpt-oss-120b`, which gave 3 of 3 valid first answers in 820–1,414 ms and supports strict JSON-schema output (ADR 0005).

**Problem:** A test for a Groq server error timed out, because the AI SDK retried with exponential backoff (about 6 s).
**Solution:** The mocked errors send a `retry-after-ms: 1` header, so tests run fast while production keeps the backoff.

## Infrastructure and deployment

**Problem:** The deploy user needs the `docker` group, but cloud-init creates users before it installs packages. The first fix, creating the group in cloud-init, could have broken the Docker install.
**Solution:** The user is added to the group in `runcmd`, after the `docker.io` package has created it. The deploys that run as this user have passed since T12.

**Problem:** The first deploy failed with "Not authorized to perform sts:AssumeRoleWithWebIdentity". The repository sends GitHub's immutable OIDC subject, with numeric IDs, but the AWS trust policy expected the short format.
**Solution:** The trust policy uses the immutable subject prefix. After the change, the first deploys to staging and production both passed.

**Problem:** Staging and production deploy to the same server, so two deploys at once could break each other in three ways: replacing `deploy.sh` while it ran, one deploy's `docker logout` breaking the other's image pull, and a skipped CI run when pushes came quickly.
**Solution:**

- The file copy runs under the deploy lock. `deploy.sh` and the compose file are replaced atomically; the Caddyfile is copied in place, because Caddy's single-file mount follows the original file.
- Each deploy logs in with its own temporary Docker config.
- CI gets one concurrency group per run.

**Problem:** The rollback test (T20) showed that a failed staging deploy leaves staging on the broken image, and that the `main` deploy does not check staging's health.
**Solution:** That staging is not rolled back is by design: only production rolls back. Not merging `develop` into `main` while staging is red is a rule, not something the code enforces.

**Problem:** Moving production to a domain would have broken the deploy's own health check, which calls Caddy at `http://127.0.0.1`.
**Solution:** The Caddyfile keeps a catch-all `http://` site next to the HTTPS domain. All routes were tested locally with Caddy's internal certificate authority before the deploy.

## Domain and DNS

**Problem:** The newly bought domain did not resolve. Public resolvers answered "no such domain" because the `.watch` registry had not yet delegated it to Porkbun's nameservers. Alex's own machine kept the cached answer after the public resolvers had the domain.
**Solution:** Querying the registry's and Porkbun's nameservers directly showed where the delay was. The domain resolved once the registry published it, and Alex's browser worked once the cached answer had most likely expired.

**Problem:** Two DNS record mistakes: first only the bare domain had a record, so `www` failed; then that record was changed into the `*` record, so the bare domain failed.
**Solution:** Porkbun has two A records to the Elastic IP, one for the bare domain and one for `*`, and no AAAA record.

## User interface

**Problem:** On a 375 px screen, the two buttons on the answer page did not fit side by side, and a long title could push "Add" out of a search result. The approved design only showed desktop.
**Solution:** Below 880 px the buttons stack at full width, and long titles can break onto the next line. Alex then checked both pages at 375 px and with the keyboard only.

## Working with Claude Code

The project was built with Claude Code, using hooks that format code and block dangerous shell commands.

**Problem:** The format hook runs `eslint --fix` after every edit. It turned a `let` into a `const` between two edits, which broke the typecheck.
**Solution:** Changed it back, and edits that declare and reassign a variable are made in one step.

**Problem:** The guard hook matches text anywhere in a shell command, so it blocked harmless commands that only wrote words like "terraform apply", ".env" or `process.env` into a file.
**Solution:** Documents and code that mention those words are written with the file tools. The hook was not changed. Whether to narrow it is Alex's decision.

## Testing

**Problem:** T23 planned a test by friends on real phones, but Alex was the only tester.
**Solution:** Alex tested production in Zen and in Firefox on a mobile phone, over mobile data and Wi-Fi, tried every flow, and found nothing out of order. The other kinds of testing are described in the completion phase.

