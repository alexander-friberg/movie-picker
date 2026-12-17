# Group Movie Picker – Research Phase & Planning

Alexander Friberg · 2026-12-02

## Introduction

The project is a one-page web app that helps a group of friends decide which movie to watch. Everyone adds the movies they would like to see to a shared list, and an AI picks the one that suits the group best and explains why.

**The problem:** A group often has several movie ideas and no good way to settle on one. The discussion drags on, and the evening is half over before anything starts.

**How it works:**

- A search box gives autocomplete suggestions from TMDB as you type. Choosing a suggestion adds that movie to the list.
- A box next to it shows every movie the group has added.
- A "Pick for us" button sends the list to the AI and redirects to the answer page.

There are no accounts, rooms or login. The list only lives in the browser for the current session (sessionStorage).

**Why GenAI is central:** Choosing between a handful of movies means weighing genres, length, tone and ratings against each other, then explaining the choice so the group accepts it. That is a judgement task plain code does poorly. The AI makes the decision and writes the reasoning; without it, the app has no purpose.

**Goal of the research phase:** Find a reliable source of movie data, choose a free or cheap AI provider, decide on frameworks and libraries, decide how to host and deploy in AWS, and break the work into a plan.

## Information gathering

Most information came from official documentation, because pricing, free tiers and terms change often and many blog posts are outdated. Community forums were only used to check practical problems other developers had run into.

**Sources used**

- Official API documentation and terms: TMDB, Groq, Google Gemini API, Vercel AI SDK and AWS Free Tier.
- Claude Code documentation, for planning the agentic development workflow.
- Developer forums: TMDB support forum and Groq community forum, for real-world issues and workarounds.
- Earlier projects: experience from earlier school projects with external APIs, tests, CI and an agentic Claude Code workflow.
- Hands-on testing: small test requests to the APIs before committing to them.

**Key findings**

- **Movie data:** [TMDB's API is free for non-commercial use as long as TMDB is credited as the source](https://developer.themoviedb.org/docs/faq). Its movie search returns matching titles with an ID, release year, genres and a short overview. That is enough for both the autocomplete and the AI's decision.
- **Gemini is ruled out:** the [Gemini API terms](https://ai.google.dev/gemini-api/terms) only allow paid services for apps made available to users in the EEA, Switzerland or the UK. The free tier can therefore not be used for an app used in Sweden.
- **Groq's free tier is enough:** limits are set per model. [openai/gpt-oss-120b allows 30 requests per minute, 1,000 per day and 8,000 tokens per minute](https://console.groq.com/docs/rate-limits.md). Each decision is one AI call, so that allows about 1,000 decisions a day. Tokens per minute is the limit that matters, so prompts must stay compact.
- **Reliable AI output:** Groq's [Structured Outputs force answers to follow a JSON schema](https://console.groq.com/docs/structured-outputs.md), but strict mode only works on a few models (the gpt-oss models). The app still validates every answer itself.
- **Provider independence:** the [Vercel AI SDK](https://ai-sdk.dev/providers/ai-sdk-providers/groq) has a Groq provider and structured output (`generateText` with `Output.object`) that returns a typed object from a Zod schema. Changing AI provider becomes a one-line change.
- **AWS:** the app runs on my own AWS account. New customers get [$100 in credits, with up to $100 more](https://docs.aws.amazon.com/en_us/awsaccountbilling/latest/aboutv2/free-tier.html), and a [Free plan account expires after six months or when the credits run out](https://aws.amazon.com/free/terms). The course's "Level 3" deployment (Terraform creates an EC2 instance whose boot script clones the repo into `/srv` and serves it with Nginx) is the starting point for this project's deployment.
- **Claude Code:** project instructions live in CLAUDE.md, with scoped rules in `.claude/rules/` ([memory docs](https://code.claude.com/docs/en/memory.md)). Reusable workflows are [skills](https://code.claude.com/docs/en/skills.md), and [hooks](https://code.claude.com/docs/en/hooks-guide.md) can auto-format after edits and block edits to protected files.

## Choice of tools and technologies

The app is one TypeScript project: Next.js serves both the UI and the server code, Groq is the AI provider through the Vercel AI SDK, and TMDB is the movie data source. It runs as a Docker container on one EC2 instance. The guiding rule: real data decides which movies exist, the AI decides which one fits.

| Area            | Choice                                              | Why                                                                                                                                      | Alternatives considered                                                                                         |
| --------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Package manager | Bun                                                 | Fast installs and script runner; tests still run on Vitest via `bun run test`                                                            | npm, pnpm                                                                                                       |
| Language        | TypeScript (strict mode)                            | One typed language for frontend and backend; catches errors before runtime                                                               | Python, C#                                                                                                      |
| Framework       | Next.js (App Router)                                | UI and server code in one project; server-side code keeps API keys off the client                                                        | React SPA + separate API (two projects to deploy)                                                               |
| UI              | React + Tailwind CSS                                | Fast, consistent styling; easy to make mobile-first                                                                                      | Plain CSS, a component library                                                                                  |
| AI integration  | Vercel AI SDK (`ai`, `@ai-sdk/groq`)                | Structured output (`generateText` with `Output.object`) returns typed objects from a Zod schema; switching provider is a one-line change | Calling the Groq SDK directly                                                                                   |
| AI provider     | Groq (gpt-oss-120b, see ADR 0005)                   | Free tier, no credit card, rate-limit errors instead of charges                                                                          | Gemini (free tier not allowed for EEA users), OpenAI / Claude API (paid), Bedrock (unclear if credits cover it) |
| Validation      | Zod                                                 | One schema validates AI output, form input and TMDB responses                                                                            | Manual checks                                                                                                   |
| Movie data      | TMDB API                                            | Free for non-commercial use; title search for the autocomplete and details for each movie                                                | OMDb (no streaming data), IMDb (strict terms)                                                                   |
| State           | Browser sessionStorage, no database                 | The list only matters for the current session; no login, no rooms, nothing to store on the server                                        | SQLite (only needed if results should be saved or shared later)                                                 |
| Testing         | Vitest + MSW                                        | Fast tests; MSW fakes TMDB and Groq so tests don't use API quota                                                                         | Jest, testing against live APIs                                                                                 |
| Code quality    | ESLint, Prettier, gitleaks                          | Consistent code; gitleaks stops API keys from being committed                                                                            | —                                                                                                               |
| Packaging       | Docker (Next.js standalone output) + Docker Compose | Build once in CI; the same image runs in staging and production                                                                          | Building on the server with `git clone`                                                                         |
| Reverse proxy   | Caddy                                               | Very short config; serves the domain over automatic HTTPS, getting and renewing Let's Encrypt certificates itself (ADR 0006)             | Nginx (used in Level 3)                                                                                         |
| Infrastructure  | Terraform                                           | EC2, security group and Elastic IP defined as code, reproducible                                                                         | Clicking in the AWS console                                                                                     |
| Server setup    | cloud-init                                          | Installs Docker on first boot; the same boot-script idea as Level 3                                                                      | Ansible (more powerful, more setup)                                                                             |
| CI/CD           | GitHub Actions + GitHub Container Registry          | Tests on every PR, builds and deploys on merge                                                                                           | AWS CodePipeline                                                                                                |
| Development     | Claude Code + Neovim                                | Agentic implementation with rules and review; see the workflow section                                                                   | —                                                                                                               |

**Decoupling the AI:** all AI calls go through one module (`lib/ai`). The rest of the app only knows one function, "pick a movie from this list", so the provider or model can change without touching the UI.

## System design overview

The app runs as Docker containers on one EC2 instance and calls two external APIs: Groq for the AI and TMDB for the movie data. TMDB powers the search box, and Groq is called once, when the group asks for a pick. Nothing is stored on the server.

![System design: the browser talks to Caddy and the Next.js app on EC2, which calls TMDB for search and Groq for the pick](images/system-design.png)

The key safety check is step 5: the AI's answer must be one of the movie IDs on the group's list, so the app can never show a movie nobody added or one that doesn't exist.

## UI design

The interface is two screens, designed as a clickable mockup before any code: a minimalist dark look with cream text, one font (Inter), thin borders, square corners and one filled button per screen.

**Pick screen:** search with autocomplete on the left, the group's list on the right.

![Pick screen: headline, search field with suggestions, and tonight's list with a Pick for us button](images/pick-screen.png)

**Answer screen:** the movie the AI picked, its reason, and the rest of the list.

![Answer screen: poster, the AI's pick, the reason, the other movies on the list, and buttons to change the list or start over](images/answer-screen.png)

## Infrastructure, deployment and environments

Terraform creates the server, cloud-init prepares it, and GitHub Actions ships a tested Docker image to it. Nothing is built or edited by hand on the server.

| Layer          | Tool                   | What it does                                                                                                                      |
| -------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Infrastructure | Terraform              | Creates the EC2 instance, the security group (80 and 443 open; 8080 for staging and 22 for SSH only from my IP) and an Elastic IP |
| Server setup   | cloud-init             | Installs Docker and Docker Compose on first boot                                                                                  |
| Application    | Docker Compose + Caddy | Runs the Next.js containers; Caddy routes traffic to production and staging                                                       |
| Delivery       | GitHub Actions + GHCR  | Runs the checks, builds the image and deploys it over SSH                                                                         |

**Why not clone the repo and build on the server (as in Level 3):**

- `next build` needs a lot of memory and can crash a small instance with 1 GB of RAM.
- The server would need the whole Node.js toolchain.
- What runs in production would not be exactly what was tested in CI, and rolling back would mean rebuilding.

With Docker the image is built once in CI, and staging and production run the exact same image. Rolling back means starting the previous tag.

**Branches and environments**

- `feature/*` branches go through a pull request, and CI must pass before merging.
- `develop` deploys automatically to **staging**.
- `main` is protected and deploys the same image to **production**.

Staging and production run as two app containers on the same instance. Caddy serves production on `https://movienightpicker.watch` and staging on port 8080 over HTTP, open only to my IP. Production also still answers over HTTP on the Elastic IP (ADR 0006).

![Deployment pipeline: feature branch, CI checks, merge to develop, build and push the image, deploy to staging, merge to main, deploy to production, health check](images/deployment-pipeline.png)

A failed check stops the pipeline at the pull request; a failed health check after deploy rolls production back to the previous image.

**Resilience, realistic for one server**

- Containers use `restart: unless-stopped`, so they come back after a crash or reboot.
- A `/api/health` endpoint is checked after every deploy.
- Every image is tagged with its commit SHA, so rolling back is one command.
- There is no data on the server to back up: the app is stateless.

Full redundancy (a load balancer and several instances) is out of scope: extra instances would use up the credits. Because the app is stateless, it could later run on several instances behind a load balancer without code changes.

**Relation to Level 3 from the course:** Level 3 deployed with Terraform and a boot script that cloned the repo into `/srv` and served it with Nginx. This project keeps that base, Terraform plus a boot script, and extends it in three ways:

- The boot script (cloud-init) installs Docker instead of building the app.
- The app arrives as a tested image from CI instead of through `git clone`.
- Caddy replaces Nginx as the reverse proxy, running in a container. Like in Level 3, the site also answers on the instance's public IP and public DNS name over HTTP; production itself is served on the domain over HTTPS (ADR 0006).

**AWS account:** the app runs on my own AWS account, so it can stay online all the time. A budget alert in AWS Budgets warns before the credits run low.

**A domain with HTTPS:** production runs on the domain `movienightpicker.watch`, bought at Porkbun, with a Let's Encrypt certificate that Caddy gets and renews itself (ADR 0006). The first plan had no domain and served HTTP on the Elastic IP (ADR 0004). Let's Encrypt refuses certificates for EC2 public DNS names (`ec2-…compute.amazonaws.com`), and a short-lived certificate for the IP address was an optional task that the domain made unnecessary.

## Development workflow with Claude Code

Claude Code implements one task at a time from a written backlog, following rules stored in the repo. I review, commit and merge every change myself. The workflow builds on an earlier school project where the same setup worked well.

**Files in the repo**

| File              | Purpose                                                                                                   |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| `CLAUDE.md`       | Project summary, stack, commands, architecture rules, definition of done, forbidden actions               |
| `.claude/rules/`  | Scoped rules: testing, UI and accessibility, documentation (always in English)                            |
| `docs/tasks.md`   | Backlog: small tasks, each with acceptance criteria                                                       |
| `docs/devlog.md`  | One entry per problem: problem, cause, solution, lesson. The source for the later documentation phases    |
| `docs/decisions/` | Short decision records for bigger choices, such as Groq over Gemini or Docker over building on the server |

**Architecture rules in CLAUDE.md**

- AI calls only go through `lib/ai`, and all prompts live there.
- TMDB is the source of truth: the AI's pick must be a movie ID from the group's list.
- API keys stay on the server; secrets never use the `NEXT_PUBLIC_` prefix.
- All external data (AI output, TMDB responses, form input) is validated with Zod.
- TypeScript strict mode, no `any`.
- Definition of done: lint, typecheck and tests pass, and the devlog is updated.

**Skills (reusable workflows)**

- `/next-task`: picks the next open task, writes a short plan, implements it, runs the checks, updates the devlog and stages the changes.
- `/log-problem`: adds a devlog entry in the fixed format.
- `/adr`: writes a short decision record.
- `/write-phase`: drafts a documentation phase from the devlog entries.

**Hooks and guardrails**

- After every edit, Prettier and ESLint run on the changed file.
- Reading or editing `.env` files and CI secrets is blocked.
- Claude stages changes but never commits, pushes or merges. I write every commit message.
- No new dependencies without asking first.

**Review subagent:** before I commit, a separate reviewer agent checks the staged diff against the rules in CLAUDE.md. It has not written the code, so it reviews with fresh eyes.

## Planning

The work is split into five phases, and each one ends with something that works. The pipeline to AWS is built in phase 2, before the features, so every later change is deployed and tested in the real environment from the start.

1. **Setup and proof of concept**
   - [ ] Create the Next.js project with Bun (TypeScript, Tailwind), ESLint, Prettier and Vitest
   - [ ] Write CLAUDE.md, rules, skills and hooks; set up `docs/tasks.md` and `docs/devlog.md`
   - [ ] Get API keys for TMDB and Groq; store them in `.env.local`, which Git ignores
   - [ ] Proof of concept: one TMDB title search and one structured-output call to Groq; choose the Groq model (gpt-oss-120b; llama-3.3-70b was not available, see ADR 0005)
2. **Infrastructure and pipeline (a "hello world" all the way to production)**
   - [ ] Dockerfile with Next.js standalone output; Compose file with the app and Caddy
   - [ ] Terraform for the EC2 instance, security group and Elastic IP; cloud-init installs Docker; a budget alert in AWS Budgets
   - [ ] GitHub Actions: checks on every pull request; build, push and deploy on merge
   - [ ] Staging from `develop`, production from `main`; `/api/health` endpoint
   - [ ] Confirm both environments load from the public address
3. **Core features**
   - [ ] Search box with autocomplete: `/api/search` calls TMDB, with debounced typing
   - [ ] Movie list box: add and remove movies; keep the list in sessionStorage
   - [ ] `/api/pick`: send the list to Groq with structured output and a Zod schema (movie ID + reason)
   - [ ] Check that the returned ID is on the list, then redirect to the answer page
   - [ ] Answer page: poster, title and the AI's reason
4. **Polish and robustness**
   - [ ] Retry once when the AI answer is invalid, then fall back to the highest-rated movie on the list; retry with backoff on rate-limit errors
   - [ ] Mobile-first layout, loading states, TMDB attribution in the footer
   - [ ] Basic rate limiting on `/api/pick`; test a rollback to a previous image
   - [ ] Optional: show where the picked movie streams in Sweden (TMDB watch providers)
5. **Testing, documentation and video**
   - [ ] Unit tests for `lib/ai` and the TMDB client with mocked responses
   - [ ] Full test with friends on real phones against production
   - [ ] Write the implementation, completion and problems sections from the devlog; record the English demo video

## Problems and solutions during research

| Problem                                                                                                                                         | Solution                                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hard to choose what to build; the first ideas (IT/DevOps tools) felt like copies of tools that already exist                                    | Set three criteria: a real everyday problem, AI as the core, easy to demo. Brainstormed many ideas and picked the one that met all three.                                      |
| The AI could answer with a movie that is not on the group's list, or invent one                                                                 | The AI gets the list with TMDB IDs and must answer with one of them. The code rejects any ID that is not on the list.                                                          |
| AI answers in free text are hard for code to use                                                                                                | Structured Outputs plus Zod validation of every answer. If validation fails: retry once, then fall back to the highest-rated movie on the list.                                |
| Gemini's free tier looked attractive, but its terms only allow paid services for apps used in the EEA                                           | Chose Groq, which has a free tier without this restriction. The AI SDK keeps the provider swappable.                                                                           |
| Groq's tokens-per-minute limit can be hit if prompts contain long movie descriptions                                                            | Send only ID, title, year, genres and a shortened overview; cap the list at 10 movies; retry with backoff on rate-limit errors.                                                |
| Unclear whether AWS credits cover Bedrock model calls                                                                                           | Did not depend on Bedrock. Hosting runs on EC2; the AI runs on an external API.                                                                                                |
| Building Next.js on a small server can run out of memory, and what runs would differ from what was tested                                       | Build the Docker image once in CI and deploy the same image to staging and production.                                                                                         |
| The course's Level 3 deployment clones and builds the app on the server, which does not suit a Next.js app with separate staging and production | Kept Level 3's base (Terraform and a boot script) and extended it: the boot script installs Docker, CI delivers a tested image over SSH, and Caddy replaces Nginx.             |
| "Redundancy" on one server is limited                                                                                                           | Keep the app stateless (no database) and focus on realistic resilience: restart policies, health checks and rollback by image tag.                                             |
| Many online guides describe the old AWS Free Tier (before July 2025)                                                                            | Relied on official AWS documentation and checked publication dates.                                                                                                            |
| No domain name, and Let's Encrypt won't issue certificates for EC2 public DNS names                                                             | First served over HTTP on the Elastic IP (ADR 0004); later bought the domain `movienightpicker.watch` and served it over HTTPS with Caddy's automatic certificates (ADR 0006). |
| The autocomplete could send a TMDB request on every keystroke                                                                                   | Debounce typing, wait for at least two characters, and call TMDB through the app's own `/api/search` so the API key stays on the server.                                       |

## Sources

- [TMDB Developer FAQ](https://developer.themoviedb.org/docs/faq): pricing and attribution
- [TMDB API Terms of Use](https://themoviedb.org/api-terms-of-use)
- [TMDB: Movie watch providers](https://developer.themoviedb.org/reference/watch-providers-movie-list)
- [Gemini API Additional Terms of Service](https://ai.google.dev/gemini-api/terms)
- [Groq: Rate limits](https://console.groq.com/docs/rate-limits.md)
- [Groq: Structured Outputs](https://console.groq.com/docs/structured-outputs.md)
- [Groq community: free tier and limits](https://community.groq.com/t/is-there-a-free-tier-and-what-are-its-limits/790)
- [AI SDK: Groq provider](https://ai-sdk.dev/providers/ai-sdk-providers/groq)
- [AWS Billing docs: AWS Free Tier](https://docs.aws.amazon.com/en_us/awsaccountbilling/latest/aboutv2/free-tier.html)
- [AWS Free Tier Terms](https://aws.amazon.com/free/terms): when a Free plan account expires
- [Claude Code: Memory and CLAUDE.md](https://code.claude.com/docs/en/memory.md)
- [Claude Code: Skills](https://code.claude.com/docs/en/skills.md)
- [Claude Code: Hooks guide](https://code.claude.com/docs/en/hooks-guide.md)
- [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents.md)
