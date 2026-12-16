// @vitest-environment node
import { delay, http, HttpResponse, type JsonBodyType } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { server } from "@/mocks/server";
import { FALLBACK_REASON } from "@/lib/ai/pick-movie";
import type { Movie } from "@/lib/schemas/movie";
import { POST } from "./route";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

function movie(id: number, title: string, rating: number): Movie {
  return {
    id,
    title,
    year: 2019,
    genres: ["Comedy"],
    overview: "A movie.",
    posterPath: `/poster-${id}.jpg`,
    rating,
  };
}

const knivesOut = movie(546554, "Knives Out", 7.8);
const paddington = movie(346648, "Paddington 2", 7.6);
const spiritedAway = movie(129, "Spirited Away", 8.5); // highest rated
const list = [knivesOut, paddington, spiritedAway];

/** An OpenAI-style chat completion with the model's JSON answer, as Groq returns it. */
function answer(movieId: number, reason = "Fun for everyone."): JsonBodyType {
  return {
    id: "chatcmpl-test",
    object: "chat.completion",
    created: 1_764_000_000,
    model: "openai/gpt-oss-120b",
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content: JSON.stringify({ movieId, reason }),
        },
        finish_reason: "stop",
      },
    ],
    usage: { prompt_tokens: 100, completion_tokens: 30, total_tokens: 130 },
  };
}

/** Groq answers every request with this; returns a call counter. */
function groqReplies(reply: () => Response) {
  const calls = vi.fn(reply);
  server.use(http.post(GROQ_URL, calls));
  return calls;
}

// The rate limiter keeps its counts for the whole file, so each request comes
// from its own IP address unless a test says otherwise.
let nextIp = 1;
function pick(body: unknown, ip = `198.51.100.${nextIp++}`) {
  return POST(
    new Request("http://localhost/api/pick", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

describe("POST /api/pick", () => {
  beforeEach(() => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns the movie the AI picked from the list, with its reason", async () => {
    groqReplies(() =>
      HttpResponse.json(answer(paddington.id, "Warm and funny.")),
    );

    const response = await pick({ movies: list });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      movie: paddington,
      reason: "Warm and funny.",
    });
  });

  it("falls back to the highest-rated movie when the AI twice picks one not on the list", async () => {
    groqReplies(() => HttpResponse.json(answer(999)));

    const response = await pick({ movies: list });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      movie: spiritedAway,
      reason: FALLBACK_REASON,
    });
  });

  describe("rejects a list the AI can't pick from with 400, without calling Groq", () => {
    it.each([
      ["one movie", { movies: [knivesOut] }, "Add at least two movies."],
      [
        "eleven movies",
        {
          movies: Array.from({ length: 11 }, (_, i) =>
            movie(i + 1, `Movie ${i + 1}`, 7),
          ),
        },
        "The list can have at most 10 movies.",
      ],
      [
        "the same movie twice",
        { movies: [knivesOut, knivesOut] },
        "Each movie can only be on the list once.",
      ],
      ["no movies field", {}, "The list could not be read."],
      [
        "a movie with a missing field",
        { movies: [knivesOut, { id: 1, title: "No rating" }] },
        "The list could not be read.",
      ],
      [
        "a title over 300 characters",
        { movies: [knivesOut, { ...paddington, title: "x".repeat(301) }] },
        "The list could not be read.",
      ],
      ["a body that is not JSON", "{oops", "The list could not be read."],
      [
        "movies that is not a list",
        { movies: "x" },
        "The list could not be read.",
      ],
    ])("%s", async (_case, body, message) => {
      const groq = groqReplies(() => HttpResponse.json(answer(knivesOut.id)));

      const response = await pick(body);

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({ error: message });
      expect(groq).not.toHaveBeenCalled();
    });
  });

  it("answers 413 to a body over 64 KB, read as a stream", async () => {
    const groq = groqReplies(() => HttpResponse.json(answer(knivesOut.id)));
    const chunk = new TextEncoder().encode("x".repeat(16 * 1024));
    let sent = 0;
    // A chunked body with no Content-Length; it would go on forever.
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        controller.enqueue(chunk);
      },
    });

    const response = await POST(
      new Request("http://localhost/api/pick", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.200" },
        body: endless,
        duplex: "half",
      } as RequestInit), // duplex: required by Node for a stream body, missing from the DOM types
    );

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      error: "The list is too large.",
    });
    expect(sent).toBeLessThan(10); // stopped reading soon after 64 KB
    expect(groq).not.toHaveBeenCalled();
  });

  it("answers 413 straight away when Content-Length is over 64 KB", async () => {
    const response = await POST(
      new Request("http://localhost/api/pick", {
        method: "POST",
        headers: {
          "content-length": "100000",
          "x-forwarded-for": "198.51.100.201",
        },
        body: "{}",
      }),
    );

    expect(response.status).toBe(413);
  });

  it("accepts a movie whose overview is longer than 2000 characters", async () => {
    groqReplies(() => HttpResponse.json(answer(paddington.id)));
    const longOverview = { ...paddington, overview: "y".repeat(5000) };

    const response = await pick({ movies: [knivesOut, longOverview] });

    expect(response.status).toBe(200);
  });

  it("answers 504 when the timeout fires while Groq is still answering", async () => {
    const realTimeout = AbortSignal.timeout.bind(AbortSignal);
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => realTimeout(50));
    server.use(
      http.post(GROQ_URL, async () => {
        await delay(2000);
        return HttpResponse.json(answer(knivesOut.id));
      }),
    );

    const response = await pick({ movies: list });

    expect(response.status).toBe(504);
  });

  it("answers 503 with a try-again message when Groq keeps rate-limiting", async () => {
    groqReplies(() =>
      HttpResponse.json(
        {
          error: { message: "Rate limit reached", code: "rate_limit_exceeded" },
        },
        // retry-after-ms keeps the SDK's backoff short in tests.
        { status: 429, headers: { "retry-after-ms": "1" } },
      ),
    );

    const response = await pick({ movies: list });

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "The AI is busy right now. Please try again in a minute.",
    });
  });

  it("answers 504 when the AI takes too long", async () => {
    // The route uses AbortSignal.timeout(25 s); a signal that has already
    // timed out gives the same result without waiting.
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(
      AbortSignal.abort(
        new DOMException("The operation timed out.", "TimeoutError"),
      ),
    );
    groqReplies(() => HttpResponse.json(answer(knivesOut.id)));

    const response = await pick({ movies: list });

    expect(response.status).toBe(504);
    await expect(response.json()).resolves.toEqual({
      error: "The AI took too long. Please try again.",
    });
  });

  it("answers 502 when Groq fails", async () => {
    groqReplies(() =>
      HttpResponse.json(
        { error: { message: "Internal error" } },
        { status: 500, headers: { "retry-after-ms": "1" } },
      ),
    );

    const response = await pick({ movies: list });

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: "The AI is not working right now. Please try again.",
    });
  });

  it("answers 500 (not set up) when Groq rejects the key", async () => {
    groqReplies(() =>
      HttpResponse.json(
        { error: { message: "Invalid API Key" } },
        { status: 401 },
      ),
    );

    const response = await pick({ movies: list });

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "The AI is not set up.",
    });
  });

  it("answers 500 when the Groq key is not set, and logs why", async () => {
    vi.stubEnv("GROQ_API_KEY", "");

    const response = await pick({ movies: list });

    expect(response.status).toBe(500);
    expect(console.error).toHaveBeenCalledWith(
      "[api/pick] pick failed:",
      "AiConfigError: GROQ_API_KEY is not set",
    );
  });

  it("answers 429 with Retry-After on the 6th pick in a minute from one IP, without calling Groq", async () => {
    const groq = groqReplies(() => HttpResponse.json(answer(knivesOut.id)));
    const ip = "203.0.113.60";
    for (let i = 0; i < 5; i++) {
      expect((await pick({ movies: list }, ip)).status).toBe(200);
    }

    const response = await pick({ movies: list }, ip);

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toMatch(/^\d+$/);
    await expect(response.json()).resolves.toEqual({
      error: "Too many picks. Please wait a minute.",
    });
    expect(groq).toHaveBeenCalledTimes(5);
    // Another IP is not affected.
    expect((await pick({ movies: list }, "203.0.113.61")).status).toBe(200);
  });
});
