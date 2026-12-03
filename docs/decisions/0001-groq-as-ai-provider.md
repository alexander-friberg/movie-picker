# 0001. Groq as the AI provider, through the Vercel AI SDK

- **Status:** Accepted
- **Date:** 2026-12-02

## Context
The app needs one AI call per decision, at no cost during development and while it is online for grading. The app is used in Sweden.

## Decision
Use Groq's free tier through the Vercel AI SDK (`ai`, `@ai-sdk/groq`). All AI code lives in `lib/ai`, so the provider can be swapped by changing one module.

## Alternatives considered
- Google Gemini: has a free tier, but the Gemini API terms only allow paid services for apps made available to users in the EEA, Switzerland or the UK.
- OpenAI or the Claude API: paid per call and need a card.
- AWS Bedrock: unclear whether Free Tier credits cover third-party model calls.

## Consequences
Free with rate limits (for example 1,000 requests a day per model); going over returns HTTP 429 instead of a charge, so the app needs retry with backoff and a friendly error. Strict JSON-schema mode only works on some Groq models, so every answer is validated with Zod anyway. The final model is chosen in task T05.
