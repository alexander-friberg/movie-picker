# 0005. gpt-oss-120b as the movie-picking model

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

ADR 0001 chose Groq and left the model to task T05. The plan was to compare `openai/gpt-oss-120b` and `llama-3.3-70b-versatile` on the same six-movie list with `scripts/compare-models.ts`. The model has to return a movie ID from the list and a short reason as structured JSON. Groq's strict JSON-schema mode only works on the gpt-oss models.

In the run on 2026-12-03 (3 runs), gpt-oss-120b gave a valid answer with an ID from the list on the first try every time, with no fallback. Responses took 820–1,414 ms. Each reason was two short sentences written to the group (picks: Knives Out once, Paddington 2 twice).

## Decision

Use `openai/gpt-oss-120b` (`DEFAULT_MODEL` in `lib/ai/pick-movie.ts`), with strict JSON-schema output.

## Alternatives considered

- `llama-3.3-70b-versatile`: could not be tested. Every request failed with "The model `llama-3.3-70b-versatile` does not exist or you do not have access to it." It is either retired or not available to this account.
- Another Groq model, such as `openai/gpt-oss-20b` or a Llama 4 model: not tried. gpt-oss-120b already met every requirement, and the model is one argument to `pickMovie`, so another can be tested later with the same script.

## Consequences

Strict JSON-schema mode makes invalid answers unlikely, but `pickMovie` still validates every answer and keeps its retry and fallback. The free tier for this model allows 30 requests a minute and 1,000 a day (see the research), which is enough for the app. Groq can retire models or limit access to them, as the Llama 3.3 70B error shows. If gpt-oss-120b becomes unavailable, calls fail with the same "does not exist" error, so the fix is to test a replacement with `scripts/compare-models.ts` and change `DEFAULT_MODEL`.
