import { z } from "zod";
import { LIST_MAX } from "./list";
import { movieSchema } from "./movie";

export const PICK_MIN_MOVIES = 2;

// The list comes from the browser, so anyone can send anything here. The size
// limits keep a hand-made request from putting huge texts into the AI prompt
// (the prompt itself shortens overviews to 200 characters). Overviews come in
// full from TMDB and can be long, so they are cut, not rejected: a real movie
// must never make the pick fail.
const pickMovieInputSchema = movieSchema.extend({
  title: z.string().trim().min(1).max(300),
  genres: z.array(z.string().max(40)).max(10),
  overview: z.string().transform((overview) => overview.slice(0, 2000)),
  posterPath: z.string().max(200).nullable(),
});

/** Body of POST /api/pick. */
export const pickRequestSchema = z.object({
  movies: z
    .array(pickMovieInputSchema)
    .min(PICK_MIN_MOVIES, { error: "Add at least two movies." })
    .max(LIST_MAX, {
      error: `The list can have at most ${LIST_MAX} movies.`,
    })
    .refine(
      (movies) =>
        new Set(movies.map((movie) => movie.id)).size === movies.length,
      { error: "Each movie can only be on the list once." },
    ),
});

/** 200 response of POST /api/pick: the chosen movie from the list, and why. */
export const pickResponseSchema = z.object({
  movie: movieSchema,
  reason: z.string().min(1),
});
export type PickResponse = z.infer<typeof pickResponseSchema>;
