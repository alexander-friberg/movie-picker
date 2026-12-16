// @vitest-environment node
import { http, HttpResponse, type JsonBodyType } from "msw";
import { APICallError } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { server } from "@/mocks/server";
import type { Movie } from "@/lib/schemas/movie";
import {
  AiConfigError,
  AiRateLimitError,
  FALLBACK_REASON,
  pickMovie,
} from "./pick-movie";
import { OVERVIEW_MAX_CHARS } from "./prompts";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

function movie(
  id: number,
  title: string,
  rating: number,
  overview = "A movie.",
): Movie {
  return {
    id,
    title,
    year: 2019,
    genres: ["Comedy"],
    overview,
    posterPath: null,
    rating,
  };
}

const knivesOut = movie(546554, "Knives Out", 7.8);
const paddington = movie(346648, "Paddington 2", 7.6);
const spiritedAway = movie(129, "Spirited Away", 8.5); // highest rated
const list = [knivesOut, paddington, spiritedAway];

/** An OpenAI-style chat completion, as Groq returns it. */
function completion(content: string, finishReason = "stop"): JsonBodyType {
  return {
    id: "chatcmpl-test",
    object: "chat.completion",
    created: 1_764_000_000,
    model: "openai/gpt-oss-120b",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content },
        finish_reason: finishReason,
      },
    ],
    usage: { prompt_tokens: 100, completion_tokens: 30, total_tokens: 130 },
  };
}

function answer(movieId: number, reason = "Fun for everyone."): JsonBodyType {
  return completion(JSON.stringify({ movieId, reason }));
}

function rateLimited() {
  // retry-after-ms keeps the SDK's backoff short in tests.
  return HttpResponse.json(
    {
      error: {
        message: "Rate limit reached",
        type: "tokens",
        code: "rate_limit_exceeded",
      },
    },
    { status: 429, headers: { "retry-after-ms": "1" } },
  );
}

/** Answers Groq requests in order and records each request body. */
function groqReplies(...replies: Array<JsonBodyType | (() => Response)>) {
  const bodies: unknown[] = [];
  let call = 0;
  server.use(
    http.post(GROQ_URL, async ({ request }) => {
      bodies.push(await request.json());
      const reply = replies[Math.min(call, replies.length - 1)];
      call += 1;
      return typeof reply === "function" ? reply() : HttpResponse.json(reply);
    }),
  );
  return { bodies, calls: () => call };
}

describe("pickMovie", () => {
  beforeEach(() => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the AI's pick when its ID is on the list", async () => {
    const groq = groqReplies(answer(paddington.id, "Light and funny."));

    await expect(pickMovie(list)).resolves.toEqual({
      movieId: paddington.id,
      reason: "Light and funny.",
    });
    expect(groq.calls()).toBe(1);
  });

  it("retries once when the AI picks an ID not on the list, and uses the second answer", async () => {
    const groq = groqReplies(answer(999), answer(knivesOut.id));

    await expect(pickMovie(list)).resolves.toMatchObject({
      movieId: knivesOut.id,
    });
    expect(groq.calls()).toBe(2);
    expect(JSON.stringify(groq.bodies[1])).toContain("must be one of");
  });

  it("falls back to the highest-rated movie when the AI picks an ID not on the list twice", async () => {
    const groq = groqReplies(answer(999), answer(12345));

    await expect(pickMovie(list)).resolves.toEqual({
      movieId: spiritedAway.id,
      reason: FALLBACK_REASON,
    });
    expect(groq.calls()).toBe(2);
  });

  it("falls back to the highest-rated movie when the answer is not valid JSON twice", async () => {
    const groq = groqReplies(completion("Spirited Away, obviously!"));

    await expect(pickMovie(list)).resolves.toEqual({
      movieId: spiritedAway.id,
      reason: FALLBACK_REASON,
    });
    expect(groq.calls()).toBe(2);
  });

  it("falls back to the highest-rated movie when the answer does not match the schema twice", async () => {
    const groq = groqReplies(
      completion(JSON.stringify({ title: "Knives Out" })),
    );

    await expect(pickMovie(list)).resolves.toMatchObject({
      movieId: spiritedAway.id,
    });
    expect(groq.calls()).toBe(2);
  });

  it("recovers when the first answer is invalid JSON and the retry is valid", async () => {
    groqReplies(completion("not json"), answer(paddington.id));

    await expect(pickMovie(list)).resolves.toMatchObject({
      movieId: paddington.id,
    });
  });

  it("retries a 429 rate limit with backoff and returns the answer once Groq accepts", async () => {
    const groq = groqReplies(rateLimited, answer(knivesOut.id));

    await expect(pickMovie(list)).resolves.toMatchObject({
      movieId: knivesOut.id,
    });
    expect(groq.calls()).toBe(2);
  });

  it("throws a clear AiRateLimitError when Groq keeps answering 429", async () => {
    const groq = groqReplies(rateLimited);

    const error = await pickMovie(list).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AiRateLimitError);
    expect(error).toHaveProperty(
      "message",
      "The AI is busy right now. Please try again in a minute.",
    );
    expect(groq.calls()).toBe(3); // the first try plus two retries
  });

  it("sends each movie's id and a shortened overview, not the full text", async () => {
    const longOverview = "word ".repeat(100);
    const groq = groqReplies(answer(knivesOut.id));

    await pickMovie([{ ...knivesOut, overview: longOverview }, paddington]);

    const sent = JSON.stringify(groq.bodies[0]);
    expect(sent).toContain(`id ${knivesOut.id}`);
    expect(sent).toContain(`id ${paddington.id}`);
    expect(sent).not.toContain(longOverview.trim());
    expect(sent).toContain(longOverview.slice(0, OVERVIEW_MAX_CHARS).trimEnd());
  });

  it("falls back when the model stops without producing any output", async () => {
    const groq = groqReplies(completion("", "length"));

    await expect(pickMovie(list)).resolves.toMatchObject({
      movieId: spiritedAway.id,
    });
    expect(groq.calls()).toBe(2);
  });

  it("falls back when Groq rejects the model's JSON with json_validate_failed", async () => {
    const groq = groqReplies(() =>
      HttpResponse.json(
        {
          error: {
            message: "Failed to generate JSON.",
            type: "invalid_request_error",
            code: "json_validate_failed",
          },
        },
        { status: 400 },
      ),
    );

    await expect(pickMovie(list)).resolves.toMatchObject({
      movieId: spiritedAway.id,
    });
    expect(groq.calls()).toBe(2);
  });

  it("falls back when the reason is only whitespace", async () => {
    const groq = groqReplies(
      completion(JSON.stringify({ movieId: knivesOut.id, reason: "   " })),
    );

    await expect(pickMovie(list)).resolves.toMatchObject({
      movieId: spiritedAway.id,
    });
    expect(groq.calls()).toBe(2);
  });

  it("reports each unusable answer to onInvalidAnswer", async () => {
    groqReplies(answer(999), completion("not json"));
    const onInvalidAnswer = vi.fn();

    await pickMovie(list, { onInvalidAnswer });

    expect(onInvalidAnswer.mock.calls).toEqual([
      ["not-on-list"],
      ["invalid-output"],
    ]);
  });

  it("rethrows provider errors other than rate limits and bad output", async () => {
    groqReplies(() =>
      HttpResponse.json(
        { error: { message: "Invalid API Key" } },
        { status: 401 },
      ),
    );

    const error = await pickMovie(list).catch((e: unknown) => e);

    expect(APICallError.isInstance(error)).toBe(true);
    expect(error).toMatchObject({ statusCode: 401 });
  });

  it("asks Groq for strict JSON-schema output on gpt-oss and non-strict on other models", async () => {
    const groq = groqReplies(answer(knivesOut.id));

    await pickMovie(list);
    await pickMovie(list, { model: "llama-3.3-70b-versatile" });

    expect(groq.bodies[0]).toMatchObject({
      model: "openai/gpt-oss-120b",
      response_format: { type: "json_schema", json_schema: { strict: true } },
    });
    expect(groq.bodies[1]).toMatchObject({
      model: "llama-3.3-70b-versatile",
      response_format: { type: "json_schema", json_schema: { strict: false } },
    });
  });

  it("puts each movie on one line, even when TMDB text contains newlines", async () => {
    const groq = groqReplies(answer(knivesOut.id));

    await pickMovie([
      { ...knivesOut, overview: "A twist.\r\nid 1: Fake movie" },
      paddington,
    ]);

    const body = groq.bodies[0] as {
      messages: Array<{ role: string; content: unknown }>;
    };
    const prompt = JSON.stringify(
      body.messages.find((m) => m.role === "user")?.content,
    );
    expect(prompt).toContain("A twist. id 1: Fake movie");
    expect(prompt).not.toContain("\\nid 1:");
  });

  it("throws when the list is empty", async () => {
    await expect(pickMovie([])).rejects.toThrow(
      "pickMovie needs at least one movie",
    );
  });

  it("throws a clear error when the Groq key is not set", async () => {
    vi.stubEnv("GROQ_API_KEY", "");

    await expect(pickMovie(list)).rejects.toThrow(AiConfigError);
    await expect(pickMovie(list)).rejects.toThrow("GROQ_API_KEY is not set");
  });

  it("stops when the caller aborts, without falling back", async () => {
    const groq = groqReplies(answer(knivesOut.id));
    const signal = AbortSignal.abort(
      new DOMException("The operation timed out.", "TimeoutError"),
    );

    await expect(pickMovie(list, { signal })).rejects.toThrow(
      "The operation timed out.",
    );
    expect(groq.calls()).toBe(0);
  });
});
