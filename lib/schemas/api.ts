import { z } from "zod";

/** Body of every error response from the app's API routes. */
export const apiErrorSchema = z.object({ error: z.string().min(1) });
export type ApiError = z.infer<typeof apiErrorSchema>;
