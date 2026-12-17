import "server-only";
import { z } from "zod";
import type { Movie } from "@/lib/schemas/movie";
import { genreNames } from "./genres";

export const TMDB_API_URL = "https://api.themoviedb.org/3";

/** TMDB answered with a non-2xx status. */
export class TmdbError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "TmdbError";
  }
}

/** TMDB_API_KEY is missing from the server's environment. */
export class TmdbConfigError extends Error {
  constructor() {
    super("TMDB_API_KEY is not set");
    this.name = "TmdbConfigError";
  }
}

const TIMEOUT_MS = 5000;

// The outer shape must match. Each result is checked on its own, so one bad
// row from TMDB's community data doesn't break the whole search.
const searchResponseSchema = z.object({ results: z.array(z.unknown()) });

// Only the fields we use; Zod drops the rest.
const tmdbMovieSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1),
  release_date: z.string().nullish(),
  genre_ids: z.array(z.number().int()),
  overview: z.string(),
  poster_path: z.string().nullable(),
  vote_average: z.number().min(0).max(10),
});

type TmdbMovie = z.infer<typeof tmdbMovieSchema>;

function toMovie(movie: TmdbMovie): Movie {
  // release_date is "YYYY-MM-DD", or "" / null / missing when unknown.
  const year = Number.parseInt(movie.release_date?.slice(0, 4) ?? "", 10);
  return {
    id: movie.id,
    title: movie.title,
    year: Number.isNaN(year) ? null : year,
    genres: genreNames(movie.genre_ids),
    overview: movie.overview,
    posterPath: movie.poster_path,
    rating: movie.vote_average,
  };
}

/**
 * Searches TMDB for movies by title. Results that don't match the expected
 * shape are skipped.
 *
 * Throws:
 * - TmdbConfigError when TMDB_API_KEY is not set
 * - TmdbError on a non-2xx answer (has `status`)
 * - ZodError when the response is not a TMDB search response at all
 * - DOMException "TimeoutError" when TMDB takes longer than 5 s
 * - TypeError on network failure, SyntaxError on a non-JSON body
 */
export async function searchMovies(query: string): Promise<Movie[]> {
  const token = process.env.TMDB_API_KEY;
  if (!token) {
    throw new TmdbConfigError();
  }

  const url = new URL(`${TMDB_API_URL}/search/movie`);
  url.search = new URLSearchParams({
    query,
    include_adult: "false",
    language: "en-US",
    page: "1",
  }).toString();

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new TmdbError(
      `TMDB search failed with status ${response.status}`,
      response.status,
    );
  }

  const body = searchResponseSchema.parse(await response.json());
  return body.results.flatMap((row) => {
    const parsed = tmdbMovieSchema.safeParse(row);
    return parsed.success ? [toMovie(parsed.data)] : [];
  });
}
