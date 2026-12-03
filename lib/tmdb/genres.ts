import "server-only";

/**
 * TMDB's movie genres (GET /3/genre/movie/list, language en-US).
 * Search results only carry genre IDs; this list rarely changes, so it is kept
 * here instead of fetching it on every search.
 */
const MOVIE_GENRES: Readonly<Record<number, string>> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Science Fiction",
  10770: "TV Movie",
  53: "Thriller",
  10752: "War",
  37: "Western",
};

/** Maps TMDB genre IDs to names, skipping IDs it doesn't know. */
export function genreNames(ids: readonly number[]): string[] {
  return ids.flatMap((id) => {
    const name = MOVIE_GENRES[id];
    return name === undefined ? [] : [name];
  });
}
