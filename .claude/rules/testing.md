---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "lib/**/*.ts"
  - "app/api/**/*.ts"
---

# Testing rules

- Run tests with `bun run test` (Vitest). `bun test` is Bun's own runner and is not used here.
- Test files sit next to the code: `pick-movie.ts` → `pick-movie.test.ts`.
- External HTTP (TMDB, Groq) is always mocked with MSW. A test that reaches the network is a bug.
- `lib/ai` is tested at its boundary: given a list, a mocked model answer and the schema, check what `pickMovie` returns. Cover these cases at least:
  - a valid answer with an ID from the list
  - an ID that is not on the list → one retry, then the highest-rated fallback
  - invalid JSON or a schema mismatch → same retry and fallback
  - a 429 rate-limit error → backoff and retry, then a clear error
- API routes are tested for input validation (too short query, more than 10 movies, missing fields) and status codes.
- Test names say the behaviour: `it("falls back to the highest-rated movie when the AI picks an ID not on the list")`.
- No snapshot tests for UI. Use Testing Library queries by role and label, which also checks accessibility.
