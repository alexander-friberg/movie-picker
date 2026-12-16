import "server-only";
import { createGroq, type GroqLanguageModelChatOptions } from "@ai-sdk/groq";
import {
  APICallError,
  generateText,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
  RetryError,
} from "ai";
import { z } from "zod";
import type { Movie } from "@/lib/schemas/movie";
import { buildPickPrompt, PICK_INSTRUCTIONS } from "./prompts";

export const DEFAULT_MODEL = "openai/gpt-oss-120b";

export const FALLBACK_REASON =
  "The AI couldn't make a clear choice this time, so here is the highest-rated movie on your list.";

/** Groq kept answering 429 after the SDK's retries with backoff. */
export class AiRateLimitError extends Error {
  constructor(options?: { cause?: unknown }) {
    super("The AI is busy right now. Please try again in a minute.", options);
    this.name = "AiRateLimitError";
  }
}

/** GROQ_API_KEY is missing from the server's environment. */
export class AiConfigError extends Error {
  constructor() {
    super("GROQ_API_KEY is not set");
    this.name = "AiConfigError";
  }
}

export type Pick = { movieId: number; reason: string };

/** Why an answer was not usable and is being retried (or replaced by the fallback). */
export type InvalidAnswer = "not-on-list" | "invalid-output";

export type PickMovieOptions = {
  /** Groq model id; defaults to DEFAULT_MODEL. */
  model?: string;
  /** Called for each unusable answer. Used by scripts/compare-models.ts. */
  onInvalidAnswer?: (why: InvalidAnswer) => void;
  /** Aborts the AI call, e.g. on a timeout in /api/pick. */
  signal?: AbortSignal;
};

const pickSchema = z.object({
  movieId: z
    .number()
    .int()
    .describe("The id of the chosen movie, exactly as given in the list"),
  reason: z
    .string()
    .trim()
    .min(1)
    .max(600)
    .describe("Two or three short sentences, written to the group"),
});

/**
 * HTTP status of the Groq response behind an error from pickMovie, if there
 * was one (e.g. 401 for a wrong key). Lets callers tell errors apart without
 * importing the AI SDK themselves (CLAUDE.md rule 1).
 */
export function aiProviderStatus(error: unknown): number | undefined {
  const last = RetryError.isInstance(error) ? error.lastError : error;
  return APICallError.isInstance(last) ? last.statusCode : undefined;
}

function isRateLimit(error: unknown): boolean {
  const last = RetryError.isInstance(error) ? error.lastError : error;
  return APICallError.isInstance(last) && last.statusCode === 429;
}

/** The model's answer was missing, not JSON, or didn't match the schema. */
function isInvalidOutput(error: unknown): boolean {
  return (
    NoObjectGeneratedError.isInstance(error) ||
    NoOutputGeneratedError.isInstance(error) ||
    // Groq checks JSON output itself and answers 400 json_validate_failed when it fails.
    (APICallError.isInstance(error) &&
      error.statusCode === 400 &&
      (error.responseBody ?? "").includes("json_validate_failed"))
  );
}

function highestRated(movies: readonly Movie[]): Movie {
  return movies.reduce((best, movie) =>
    movie.rating > best.rating ? movie : best,
  );
}

/** Groq's strict JSON-schema mode only works on the gpt-oss models. */
function groqOptions(model: string): GroqLanguageModelChatOptions {
  return { strictJsonSchema: model.startsWith("openai/gpt-oss") };
}

/**
 * Asks the AI which movie on the list suits the group best.
 *
 * The answer's movieId must be on the list. An answer that is off the list,
 * missing, not valid JSON or not matching the schema is retried once; after
 * that the highest-rated movie on the list is returned.
 *
 * Throws:
 * - AiConfigError when GROQ_API_KEY is not set
 * - AiRateLimitError when Groq still answers 429 after the SDK's retries.
 *   The SDK honours Groq's retry-after header (under 60 s), so this can take
 *   a while; the /api/pick route decides on a timeout (T16).
 * - the SDK's RetryError / APICallError for other provider failures (5xx,
 *   auth, network): an outage is reported, not hidden behind the fallback.
 */
export async function pickMovie(
  movies: readonly Movie[],
  options: PickMovieOptions = {},
): Promise<Pick> {
  if (movies.length === 0) {
    throw new Error("pickMovie needs at least one movie");
  }
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new AiConfigError();
  }

  const model = options.model ?? DEFAULT_MODEL;
  const groq = createGroq({ apiKey });
  const allowedIds = new Set(movies.map((movie) => movie.id));

  for (const isRetry of [false, true]) {
    try {
      const { output } = await generateText({
        model: groq(model),
        instructions: PICK_INSTRUCTIONS,
        prompt: buildPickPrompt(movies, isRetry),
        output: Output.object({ schema: pickSchema }),
        providerOptions: { groq: groqOptions(model) },
        maxRetries: 2,
        abortSignal: options.signal,
      });
      if (allowedIds.has(output.movieId)) {
        return output;
      }
      options.onInvalidAnswer?.("not-on-list");
    } catch (error) {
      if (isRateLimit(error)) {
        throw new AiRateLimitError({ cause: error });
      }
      if (!isInvalidOutput(error)) {
        throw error;
      }
      options.onInvalidAnswer?.("invalid-output");
    }
  }

  return { movieId: highestRated(movies).id, reason: FALLBACK_REASON };
}
