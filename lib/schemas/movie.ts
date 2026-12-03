import { z } from "zod";

/** A movie as the app uses it, built from TMDB data. */
export const movieSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1),
  /** Release year, or null when TMDB has no release date. */
  year: z.number().int().nullable(),
  genres: z.array(z.string()),
  overview: z.string(),
  /** TMDB poster path such as "/abc.jpg", or null when there is no poster. */
  posterPath: z.string().nullable(),
  /** TMDB average vote, 0–10. */
  rating: z.number().min(0).max(10),
});

export type Movie = z.infer<typeof movieSchema>;
