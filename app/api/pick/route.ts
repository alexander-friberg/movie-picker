import {
  AiConfigError,
  AiRateLimitError,
  aiProviderStatus,
  pickMovie,
} from "@/lib/ai/pick-movie";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import type { ApiError } from "@/lib/schemas/api";
import { pickRequestSchema, type PickResponse } from "@/lib/schemas/pick";

// 5 picks per minute per IP. A pick is the expensive call: Groq's free tier
// limits requests per minute and per day for the whole app.
const isAllowed = createRateLimiter({ limit: 5, windowMs: 60_000 });

const MAX_BODY_BYTES = 64 * 1024;
// pickMovie may wait out Groq's retry-after; the user shouldn't wait that long.
const TIMEOUT_MS = 25_000;

const UNREADABLE = "The list could not be read.";
const TOO_LARGE = "The list is too large.";

function errorResponse(status: number, message: string, headers?: HeadersInit) {
  return Response.json({ error: message } satisfies ApiError, {
    status,
    headers,
  });
}

/** POST /api/pick with { movies }: the AI picks one movie and says why. */
export async function POST(request: Request) {
  const limit = isAllowed(clientIp(request));
  if (!limit.allowed) {
    return errorResponse(429, "Too many picks. Please wait a minute.", {
      "Retry-After": String(limit.retryAfterSeconds),
    });
  }

  const text = await readBody(request, MAX_BODY_BYTES);
  if (text === null) {
    return errorResponse(413, TOO_LARGE);
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return errorResponse(400, UNREADABLE);
  }
  const body = pickRequestSchema.safeParse(json);
  if (!body.success) {
    return errorResponse(400, listMessage(body.error.issues));
  }
  const { movies } = body.data;

  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const pick = await pickMovie(movies, { signal });
    const movie = movies.find((m) => m.id === pick.movieId);
    if (!movie) {
      // pickMovie only returns IDs from the list; this guards the contract.
      throw new Error(`pickMovie returned ${pick.movieId}, not on the list`);
    }
    return Response.json({
      movie,
      reason: pick.reason,
    } satisfies PickResponse);
  } catch (error) {
    // The cause goes to the server log (docker logs); the user gets a short message.
    console.error("[api/pick] pick failed:", describe(error));
    if (signal.aborted) {
      return errorResponse(504, "The AI took too long. Please try again.");
    }
    if (error instanceof AiRateLimitError) {
      return errorResponse(503, error.message);
    }
    const status = aiProviderStatus(error);
    if (error instanceof AiConfigError || status === 401 || status === 403) {
      return errorResponse(500, "The AI is not set up.");
    }
    return errorResponse(
      502,
      "The AI is not working right now. Please try again.",
    );
  }
}

/**
 * The body as text, or null when it is over maxBytes. Reads the stream and
 * stops at the limit, so a huge request is never held in memory (neither
 * Caddy nor Next.js limits the body size of a route handler). Content-Length
 * is checked first, but a chunked request has none.
 */
async function readBody(
  request: Request,
  maxBytes: number,
): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  if (!request.body) return "";

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/** The first problem with the list, worded for the user. */
function listMessage(
  issues: ReadonlyArray<{ code: string; path: PropertyKey[]; message: string }>,
): string {
  // Only the schema's own messages about the list as a whole (too few, too
  // many, duplicates) are written for the user. Anything else means the
  // request wasn't made by the app.
  const movies = issues.filter(
    (issue) => issue.path.length === 1 && issue.path[0] === "movies",
  );
  // { movies: "x" } also gets "too small"; it is not a list at all.
  if (movies.some((issue) => issue.code === "invalid_type")) return UNREADABLE;
  const listIssue = issues.find(
    (issue) =>
      issue.path.length === 1 &&
      issue.path[0] === "movies" &&
      ["too_small", "too_big", "custom"].includes(issue.code),
  );
  return listIssue?.message ?? UNREADABLE;
}

function describe(error: unknown): string {
  const status = aiProviderStatus(error);
  if (error instanceof Error) {
    return `${error.name}${status ? ` ${status}` : ""}: ${error.message}`;
  }
  return String(error);
}
