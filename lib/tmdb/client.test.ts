// @vitest-environment node
import { http, HttpResponse, type JsonBodyType } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { server } from "@/mocks/server";
import { searchMovies, TMDB_API_URL, TmdbError } from "./client";

const SEARCH_URL = `${TMDB_API_URL}/search/movie`;

const paddington = {
  id: 346648,
  title: "Paddington 2",
  release_date: "2017-11-09",
  genre_ids: [10751, 35, 12],
  overview: "Paddington takes on odd jobs to buy a gift for Aunt Lucy.",
  poster_path: "/paddington.jpg",
  vote_average: 7.6,
  popularity: 31.2, // extra TMDB field we don't use
};

function respondWith(body: JsonBodyType, status = 200) {
  server.use(http.get(SEARCH_URL, () => HttpResponse.json(body, { status })));
}

describe("searchMovies", () => {
  beforeEach(() => {
    vi.stubEnv("TMDB_API_KEY", "test-token");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns matching movies with year, genre names and rating", async () => {
    respondWith({ page: 1, results: [paddington], total_results: 1 });

    await expect(searchMovies("paddington")).resolves.toEqual([
      {
        id: 346648,
        title: "Paddington 2",
        year: 2017,
        genres: ["Family", "Comedy", "Adventure"],
        overview: "Paddington takes on odd jobs to buy a gift for Aunt Lucy.",
        posterPath: "/paddington.jpg",
        rating: 7.6,
      },
    ]);
  });

  it("uses null for a missing release date and poster, and skips unknown genre IDs", async () => {
    respondWith({
      results: [
        {
          ...paddington,
          release_date: "",
          poster_path: null,
          genre_ids: [35, 99999],
        },
      ],
    });

    const [movie] = await searchMovies("paddington");

    expect(movie).toMatchObject({
      year: null,
      posterPath: null,
      genres: ["Comedy"],
    });
  });

  it("returns an empty list when TMDB finds nothing", async () => {
    respondWith({ page: 1, results: [], total_results: 0 });

    await expect(searchMovies("zzzzzz")).resolves.toEqual([]);
  });

  it("sends the query and the bearer token to TMDB", async () => {
    let request: Request | undefined;
    server.use(
      http.get(SEARCH_URL, ({ request: incoming }) => {
        request = incoming;
        return HttpResponse.json({ results: [] });
      }),
    );

    await searchMovies("knives out");

    expect(request).toBeDefined();
    const url = new URL(request?.url ?? "");
    expect(url.searchParams.get("query")).toBe("knives out");
    expect(url.searchParams.get("include_adult")).toBe("false");
    expect(request?.headers.get("authorization")).toBe("Bearer test-token");
  });

  it.each([401, 500])(
    "throws a TmdbError with the status when TMDB answers %i",
    async (status) => {
      respondWith({ status_message: "error" }, status);

      const error = await searchMovies("paddington").catch((e: unknown) => e);

      expect(error).toBeInstanceOf(TmdbError);
      expect(error).toMatchObject({ status });
    },
  );

  it("skips results that don't match the expected shape and keeps the rest", async () => {
    respondWith({
      results: [
        { id: "not-a-number" },
        { ...paddington, title: "" },
        paddington,
      ],
    });

    const movies = await searchMovies("paddington");

    expect(movies.map((movie) => movie.id)).toEqual([paddington.id]);
  });

  it("accepts a null release date", async () => {
    respondWith({ results: [{ ...paddington, release_date: null }] });

    const [movie] = await searchMovies("paddington");

    expect(movie?.year).toBeNull();
  });

  it("throws a ZodError when the response is not a search response", async () => {
    respondWith({ status_message: "unexpected" });

    await expect(searchMovies("paddington")).rejects.toBeInstanceOf(z.ZodError);
  });

  it("throws a clear error when the TMDB key is not set", async () => {
    vi.stubEnv("TMDB_API_KEY", "");

    await expect(searchMovies("paddington")).rejects.toThrow(
      "TMDB_API_KEY is not set",
    );
  });
});
