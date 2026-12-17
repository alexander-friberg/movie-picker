// @vitest-environment node
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { server } from "@/mocks/server";
import { TMDB_API_URL } from "@/lib/tmdb/client";
import { GET } from "./route";

const SEARCH_URL = `${TMDB_API_URL}/search/movie`;

function tmdbMovie(id: number, title = `Movie ${id}`) {
  return {
    id,
    title,
    release_date: "2017-11-09",
    genre_ids: [35],
    overview: `Overview of ${title}.`,
    poster_path: `/poster-${id}.jpg`,
    vote_average: 7,
  };
}

// The rate limiter keeps its counts for the whole file, so each test searches
// from its own IP address.
let nextIp = 1;
function search(q: string | null, ip = `198.51.100.${nextIp++}`) {
  const url = new URL("http://localhost/api/search");
  if (q !== null) url.searchParams.set("q", q);
  return GET(new Request(url, { headers: { "x-forwarded-for": ip } }));
}

function tmdbReplies(resolver: Parameters<typeof http.get>[1]) {
  server.use(http.get(SEARCH_URL, resolver));
}

describe("GET /api/search", () => {
  beforeEach(() => {
    vi.stubEnv("TMDB_API_KEY", "test-token");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns at most 6 matching movies in the app's movie shape", async () => {
    tmdbReplies(() =>
      HttpResponse.json({
        results: [1, 2, 3, 4, 5, 6, 7, 8].map((id) => tmdbMovie(id)),
      }),
    );

    const response = await search("movie");

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.results).toHaveLength(6);
    expect(body.results[0]).toEqual({
      id: 1,
      title: "Movie 1",
      year: 2017,
      genres: ["Comedy"],
      overview: "Overview of Movie 1.",
      posterPath: "/poster-1.jpg",
      rating: 7,
    });
  });

  it("puts movies nobody has rated after the rest, before keeping the first 6", async () => {
    const unrated = (id: number) => ({ ...tmdbMovie(id), vote_average: 0 });
    tmdbReplies(() =>
      HttpResponse.json({
        results: [
          unrated(1),
          tmdbMovie(2),
          unrated(3),
          ...[4, 5, 6, 7, 8].map((id) => tmdbMovie(id)),
        ],
      }),
    );

    const response = await search("movie");

    const body = await response.json();
    expect(body.results.map((movie: { id: number }) => movie.id)).toEqual([
      2, 4, 5, 6, 7, 8,
    ]);
  });

  it("still returns unrated movies when nothing else matches", async () => {
    tmdbReplies(() =>
      HttpResponse.json({ results: [{ ...tmdbMovie(1), vote_average: 0 }] }),
    );

    const response = await search("movie");

    const body = await response.json();
    expect(body.results).toHaveLength(1);
  });

  it("sends the trimmed query to TMDB", async () => {
    let sent: string | null = null;
    tmdbReplies(({ request }) => {
      sent = new URL(request.url).searchParams.get("query");
      return HttpResponse.json({ results: [] });
    });

    await search("  paddington  ");

    expect(sent).toBe("paddington");
  });

  it("returns an empty list when TMDB finds nothing", async () => {
    tmdbReplies(() => HttpResponse.json({ results: [] }));

    const response = await search("zzzz");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ results: [] });
  });

  describe("rejects an invalid query with 400 without calling TMDB", () => {
    it.each([
      ["missing", null, "Type at least 2 characters."],
      ["one character", "a", "Type at least 2 characters."],
      [
        "one character with spaces around it",
        "  a  ",
        "Type at least 2 characters.",
      ],
      [
        "101 characters",
        "x".repeat(101),
        "The search can be at most 100 characters.",
      ],
    ])("%s", async (_case, q, message) => {
      const tmdb = vi.fn(() => HttpResponse.json({ results: [] }));
      tmdbReplies(tmdb);

      const response = await search(q);

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({ error: message });
      expect(tmdb).not.toHaveBeenCalled();
    });
  });

  it("accepts a query of exactly 100 characters", async () => {
    tmdbReplies(() => HttpResponse.json({ results: [] }));

    const response = await search("x".repeat(100));

    expect(response.status).toBe(200);
  });

  it("answers 503 with a try-again message when TMDB rate-limits the app", async () => {
    tmdbReplies(() =>
      HttpResponse.json({ status_message: "Too many" }, { status: 429 }),
    );

    const response = await search("paddington");

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "Movie search is busy right now. Please try again in a moment.",
    });
  });

  it("answers 503 when TMDB takes too long", async () => {
    // The client uses AbortSignal.timeout(5000), which fake timers can't
    // advance; a signal that has already timed out gives the same error.
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(
      AbortSignal.abort(
        new DOMException("The operation timed out.", "TimeoutError"),
      ),
    );
    tmdbReplies(() => HttpResponse.json({ results: [] }));

    const response = await search("paddington");

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "Movie search is busy right now. Please try again in a moment.",
    });
  });

  it("answers 502 when TMDB answers 500", async () => {
    tmdbReplies(() => HttpResponse.json({}, { status: 500 }));

    const response = await search("paddington");

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error:
        "Movie search is not working right now. Please try again in a moment.",
    });
  });

  it("answers 502 when TMDB's answer is not a search response", async () => {
    tmdbReplies(() => HttpResponse.json({ nope: 1 }));

    const response = await search("paddington");

    expect(response.status).toBe(502);
  });

  it.each([401, 403])(
    "answers 500 (not set up) when TMDB rejects the key with %i",
    async (status) => {
      tmdbReplies(() => HttpResponse.json({}, { status }));

      const response = await search("paddington");

      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({
        error: "Movie search is not set up.",
      });
    },
  );

  it("answers 502 when TMDB can't be reached", async () => {
    tmdbReplies(() => HttpResponse.error());

    const response = await search("paddington");

    expect(response.status).toBe(502);
  });

  it("answers 500 when the TMDB key is not set, and logs why", async () => {
    vi.stubEnv("TMDB_API_KEY", "");

    const response = await search("paddington");

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "Movie search is not set up.",
    });
    expect(console.error).toHaveBeenCalledWith(
      "[api/search] TMDB search failed:",
      "TmdbConfigError: TMDB_API_KEY is not set",
    );
  });

  it("answers 429 with Retry-After after 30 searches in 10 seconds from one IP, without calling TMDB", async () => {
    const tmdb = vi.fn(() => HttpResponse.json({ results: [] }));
    tmdbReplies(tmdb);
    const ip = "203.0.113.50";
    for (let i = 0; i < 30; i++) {
      expect((await search("paddington", ip)).status).toBe(200);
    }

    const response = await search("paddington", ip);

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toMatch(/^\d+$/);
    await expect(response.json()).resolves.toEqual({
      error: "Too many searches. Please wait a few seconds.",
    });
    expect(tmdb).toHaveBeenCalledTimes(30);
    // Another IP is not affected.
    expect((await search("paddington", "203.0.113.51")).status).toBe(200);
  });
});
