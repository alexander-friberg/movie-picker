/**
 * Compares Groq models on the same movie list (task T05). Calls the real Groq API.
 *
 *   bun --conditions=react-server scripts/compare-models.ts [runs per model, default 3]
 *
 * Bun loads GROQ_API_KEY from .env.local. `--conditions=react-server` lets the
 * `server-only` imports in lib/ai load outside Next.js.
 */
import type { Movie } from "@/lib/schemas/movie";
import {
  AiRateLimitError,
  DEFAULT_MODEL,
  FALLBACK_REASON,
  pickMovie,
} from "@/lib/ai/pick-movie";

// Add Groq model ids here to compare them with the current model (ADR 0005).
// llama-3.3-70b-versatile was planned but is not available on Groq for this account.
const MODELS = [DEFAULT_MODEL];

// A fixed, mixed list so every model gets the same choice.
const LIST: Movie[] = [
  {
    id: 346648,
    title: "Paddington 2",
    year: 2017,
    genres: ["Family", "Comedy", "Adventure"],
    overview:
      "Paddington, now happily settled with the Brown family, picks up odd jobs to buy the perfect present for his Aunt Lucy's birthday, until the gift is stolen.",
    posterPath: null,
    rating: 7.6,
  },
  {
    id: 546554,
    title: "Knives Out",
    year: 2019,
    genres: ["Comedy", "Crime", "Mystery"],
    overview:
      "When renowned crime novelist Harlan Thrombey is found dead after his 85th birthday, the inquisitive Detective Benoit Blanc is mysteriously enlisted to investigate.",
    posterPath: null,
    rating: 7.8,
  },
  {
    id: 286217,
    title: "The Martian",
    year: 2015,
    genres: ["Drama", "Adventure", "Science Fiction"],
    overview:
      "During a manned mission to Mars, Astronaut Mark Watney is presumed dead after a fierce storm and left behind by his crew. He must find a way to survive on a hostile planet.",
    posterPath: null,
    rating: 7.7,
  },
  {
    id: 129,
    title: "Spirited Away",
    year: 2001,
    genres: ["Animation", "Family", "Fantasy"],
    overview:
      "A young girl, Chihiro, becomes trapped in a strange new world of spirits and must find the courage to free herself and her parents.",
    posterPath: null,
    rating: 8.5,
  },
  {
    id: 496243,
    title: "Parasite",
    year: 2019,
    genres: ["Comedy", "Thriller", "Drama"],
    overview:
      "All unemployed, Ki-taek's family takes a peculiar interest in the wealthy and glamorous Parks for their livelihood until they get entangled in an unexpected incident.",
    posterPath: null,
    rating: 8.5,
  },
  {
    id: 438631,
    title: "Dune",
    year: 2021,
    genres: ["Science Fiction", "Adventure"],
    overview:
      "Paul Atreides, a brilliant and gifted young man born into a great destiny beyond his understanding, must travel to the most dangerous planet in the universe.",
    posterPath: null,
    rating: 7.8,
  },
];

const requested = Number.parseInt(process.argv[2] ?? "", 10);
const runs = Number.isInteger(requested) && requested > 0 ? requested : 3;
const titleById = new Map(LIST.map((movie) => [movie.id, movie.title]));

for (const model of MODELS) {
  console.log(`\n=== ${model} ===`);
  for (let run = 1; run <= runs; run += 1) {
    const started = performance.now();
    // Bad answers that pickMovie retried, so a slow-but-valid second try is visible.
    const invalid: string[] = [];
    try {
      const pick = await pickMovie(LIST, {
        model,
        onInvalidAnswer: (why) => invalid.push(why),
      });
      const ms = Math.round(performance.now() - started);
      const fallback = pick.reason === FALLBACK_REASON ? "  [FALLBACK]" : "";
      const retried =
        invalid.length > 0 ? `  [invalid: ${invalid.join(", ")}]` : "";
      console.log(
        `#${run} ${ms} ms  ${titleById.get(pick.movieId)}${retried}${fallback}`,
      );
      console.log(`   ${pick.reason}`);
    } catch (error) {
      const label =
        error instanceof AiRateLimitError ? "RATE LIMITED" : "ERROR";
      console.log(
        `#${run} ${label}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
