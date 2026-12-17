import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import type { ApiError } from "@/lib/schemas/api";
import type { Movie } from "@/lib/schemas/movie";
import {
  SEARCH_RESULT_LIMIT,
  searchQuerySchema,
  type SearchResponse,
} from "@/lib/schemas/search";
import { searchMovies, TmdbConfigError, TmdbError } from "@/lib/tmdb/client";

// 30 searches per 10 s per IP: a debounced search box sends at most a few per
// second, and a group on one Wi-Fi shares an IP. TMDB itself allows about 50
// requests per second for the whole app.
const SEARCH_LIMIT = 30;
const SEARCH_WINDOW_MS = 10_000;
const isAllowed = createRateLimiter({
  limit: SEARCH_LIMIT,
  windowMs: SEARCH_WINDOW_MS,
});

const BUSY = "Movie search is busy right now. Please try again in a moment.";
const FAILED =
  "Movie search is not working right now. Please try again in a moment.";

function errorResponse(status: number, message: string, headers?: HeadersInit) {
  return Response.json({ error: message } satisfies ApiError, {
    status,
    headers,
  });
}

/** GET /api/search?q=<title>: up to 6 TMDB movies matching the title. */
export async function GET(request: Request) {
  const limit = isAllowed(clientIp(request));
  if (!limit.allowed) {
    return errorResponse(429, "Too many searches. Please wait a few seconds.", {
      "Retry-After": String(limit.retryAfterSeconds),
    });
  }

  const query = searchQuerySchema.safeParse(
    new URL(request.url).searchParams.get("q") ?? "",
  );
  if (!query.success) {
    return errorResponse(
      400,
      query.error.issues[0]?.message ?? "Invalid search.",
    );
  }

  try {
    const movies = await searchMovies(query.data);
    return Response.json({
      results: ratedFirst(movies).slice(0, SEARCH_RESULT_LIMIT),
    } satisfies SearchResponse);
  } catch (error) {
    // The cause goes to the server log (docker logs); the user gets a short message.
    console.error("[api/search] TMDB search failed:", describe(error));
    // A missing, wrong or revoked key is a setup problem, not a TMDB outage.
    if (
      error instanceof TmdbConfigError ||
      (error instanceof TmdbError &&
        (error.status === 401 || error.status === 403))
    ) {
      return errorResponse(500, "Movie search is not set up.");
    }
    if (error instanceof TmdbError && error.status === 429) {
      return errorResponse(503, BUSY);
    }
    if (error instanceof Error && error.name === "TimeoutError") {
      return errorResponse(503, BUSY);
    }
    return errorResponse(502, FAILED);
  }
}

/**
 * Movies nobody has rated (often obscure shorts) go after the rest, keeping
 * TMDB's order within each group. They are kept, so a new release without
 * votes yet still shows up when nothing else matches.
 */
function ratedFirst(movies: Movie[]): Movie[] {
  return [
    ...movies.filter((movie) => movie.rating > 0),
    ...movies.filter((movie) => movie.rating === 0),
  ];
}

function describe(error: unknown): string {
  if (error instanceof TmdbError) return `${error.name} ${error.status}`;
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}
