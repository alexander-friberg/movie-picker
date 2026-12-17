import { z } from "zod";
import type { Movie } from "./movie";

export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 100;
export const SEARCH_RESULT_LIMIT = 6;

/** The `q` parameter of GET /api/search, trimmed. */
export const searchQuerySchema = z
  .string()
  .trim()
  .min(SEARCH_MIN_LENGTH, {
    error: `Type at least ${SEARCH_MIN_LENGTH} characters.`,
  })
  .max(SEARCH_MAX_LENGTH, {
    error: `The search can be at most ${SEARCH_MAX_LENGTH} characters.`,
  });

/** 200 response of GET /api/search. */
export type SearchResponse = { results: Movie[] };
