# Conclusion

## What was achieved

Movie Picker is a working GenAI app, published on AWS at `https://movienightpicker.watch`. A group searches TMDB for movies, adds up to 10 to a shared list, and presses "Pick for us". An AI model (`openai/gpt-oss-120b` on Groq, ADR 0005) picks the one movie that suits the group and explains why.

![Answer screen (approved design)](../images/answer-screen.png)

The main goals from the plan were met:

- **Real data decides which movies exist; the AI only decides which one fits.** The AI's answer must be the ID of a movie on the list. Otherwise the app retries once and then falls back to the highest-rated movie on the list.
- **Secrets stay on the server.** The TMDB and Groq keys are only read in server code, and gitleaks scans every push.
- **No database:** the list lives in the browser's `sessionStorage` (ADR 0003).
- **Errors are handled:** the app shows clear messages when TMDB or Groq fail or the browser is offline, and a crash screen instead of a blank page.
- **The app works on phones and with the keyboard only:** T19 checked both pages at 375 px.
- **Every change is tested before it reaches users.** CI runs lint, typecheck, the tests (167 at the end of T18, with TMDB and Groq mocked) and a gitleaks scan on every push.
- **Staging and production share one EC2 instance, and one image is built per commit in CI (ADR 0002):**
  - Terraform creates the server.
  - A push to `develop` deploys to staging.
  - A push to `main` deploys the same image to production.
  - A failed health check rolls production back.
- **The pipeline refuses a broken release:** the T20 test showed this on staging, where a deploy with a failing health check was stopped.
- **Production runs over HTTPS** on its own domain, with a certificate that Caddy renews itself (ADR 0006).

All tasks in `docs/tasks.md` up to T23 are done, except the two optional ones: T21, which the domain replaced, and T22, where to stream in Sweden.

## What was learned

The devlog's "Lesson" lines record what each problem showed. Three themes recur in them:

- **Check the installed version's own documentation.** The AI SDK, Next.js 16 and MSW 3 had all changed since the documentation the research was based on.
- **Check what the other side actually serves and sends, not what the documentation or examples say.** Examples: the models Groq serves, the OIDC subject GitHub sends, and whether the `.watch` registry's nameserver already lists the domain.
- **Look at everything that shares a server or a proxy.** Examples: two deploys at the same time, and the deploy's own health check when Caddy's sites changed.

**What I learned:** I learned a lot about how to use AWS more programmatically, with more involved Terraform and building scripts around it (they were residual scripts with one-off uses and live in another repo).

The CI/CD with GitHub Actions taught me how pushing to a branch has a lot more bearing in a production environment. Watching `gh run watch` while pushing really showed me how automation works step by step.

Picking a domain and hooking that up was something that I've never done before, so that taught me a lot about how that goes about in regards to the Caddyfile.

I learned a lot about agentic workflows during this project and how to properly implement skills and agents. Now that the project is done, I see a lot of the flaws in my planning and orchestration of the agents. I plan to build a more efficient and complete workflow around agents in the future.

## What could be improved

Recorded in the devlog, tasks and decisions as open or left out:

- **A real user test with a group.** T23 was done by Alex alone, in Zen and in Firefox on a mobile phone. A group of friends on their own phones would test the app the way it is meant to be used.
- **Where to stream in Sweden (T22):** TMDB's watch providers could show where the picked movie can be watched.
- **Staging after a failed deploy (a process gap seen in T20):**
  - Staging stays on the broken image until the next good deploy.
  - The `main` deploy does not check staging's health.

  Today a manual rule covers this: don't merge while staging is red. A suggestion not yet in the backlog is a check before the production deploy that enforces it.

- **The production rollback on the real server:** it was only tested locally (T11a).
- **Plain HTTP on the IP:** the IP still serves production over HTTP (ADR 0006). ADR 0006 considered redirecting it to the domain, but that would need a different health check in `deploy.sh`.
- **Tooling:**
  - The guard hook could match only real `.env` file paths, instead of any text that mentions them.
  - `DEPLOY_USER` could be a repository variable instead of a secret, so GitHub stops masking that word in the logs.
- **Keeping the domain:** it is registered until 2027-12-17 and must be renewed.
- **The demo video (T25)** is still to be recorded.

- Other improvements I would like to implement are to have the AI show more of its reasoning and have each movie graded (a bar next to each poster showing its rating, and a small explanation under it of why it wasn't picked).
