import { useSyncExternalStore } from "react";
import { z } from "zod";
import { LIST_MAX } from "@/lib/schemas/list";
import { movieSchema, type Movie } from "@/lib/schemas/movie";

// The last pick, kept in sessionStorage so /result survives a reload. It holds
// the list as it was at pick time, so "Also on the list" matches the pick even
// if the list changes afterwards.

const STORAGE_KEY = "movie-picker:result";

const savedPickSchema = z.object({
  movie: movieSchema,
  reason: z.string().min(1),
  list: z.array(movieSchema).max(LIST_MAX),
});

export type SavedPick = z.infer<typeof savedPickSchema>;

// Used when sessionStorage can't be written: the result then lasts until the
// page is reloaded (moving to /result is a client-side navigation).
let memory: SavedPick | null = null;
const listeners = new Set<() => void>();
let cache: { raw: string | null; result: SavedPick | null } | null = null;

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function read(): SavedPick | null {
  const raw = storage()?.getItem(STORAGE_KEY) ?? null;
  if (raw === null) return memory;
  if (cache && cache.raw === raw) return cache.result;

  let result: SavedPick | null = null;
  try {
    const parsed = savedPickSchema.safeParse(JSON.parse(raw));
    if (parsed.success) result = parsed.data;
  } catch {
    // Not JSON: treated as no result.
  }
  cache = { raw, result };
  return result;
}

export function savePick(movie: Movie, reason: string, list: Movie[]) {
  const result: SavedPick = { movie, reason, list };
  memory = null;
  const store = storage();
  try {
    if (!store) throw new Error("no sessionStorage");
    store.setItem(STORAGE_KEY, JSON.stringify(result));
  } catch {
    memory = result;
    try {
      store?.removeItem(STORAGE_KEY);
    } catch {
      // Nothing more to do.
    }
  }
  notify();
}

export function clearPick() {
  memory = null;
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
  notify();
}

// Tells visible readers about a change (e.g. /result after "New list"). A page
// that Next.js keeps hidden (cacheComponents uses React <Activity>) has no
// subscription; it reads the store again when it is shown.
function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The last pick: undefined on the server and in the first render (not known
 * yet), null when there is none.
 */
export function useSavedPick(): SavedPick | null | undefined {
  return useSyncExternalStore(subscribe, read, () => undefined);
}
