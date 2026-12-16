import { useSyncExternalStore } from "react";
import { z } from "zod";
import { LIST_MAX } from "@/lib/schemas/list";
import { movieSchema, type Movie } from "@/lib/schemas/movie";

// Tonight's list, kept in sessionStorage: it survives a reload but not closing
// the tab (docs/research.md, ADR 0003). Every component that uses
// useTonightList() sees the same list and updates together.

const STORAGE_KEY = "movie-picker:list";
const storedListSchema = z.array(movieSchema).max(LIST_MAX);
const EMPTY: Movie[] = [];

const listeners = new Set<() => void>();
// Used when sessionStorage can't be used (some private modes): the list then
// lasts for this page view only.
let memory: Movie[] = EMPTY;
let memoryOnly = false;
// The last value read, so getSnapshot returns the same array until it changes.
let cache: { raw: string | null; list: Movie[] } | null = null;

function storage(): Storage | null {
  if (memoryOnly) return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function read(): Movie[] {
  const store = storage();
  if (!store) return memory;
  const raw = store.getItem(STORAGE_KEY);
  if (cache && cache.raw === raw) return cache.list;

  let list = EMPTY;
  if (raw !== null) {
    try {
      const parsed = storedListSchema.safeParse(JSON.parse(raw));
      if (parsed.success) list = parsed.data;
    } catch {
      // Not JSON: treated as an empty list.
    }
  }
  cache = { raw, list };
  return list;
}

function write(list: Movie[]) {
  const store = storage();
  try {
    if (!store) throw new Error("no sessionStorage");
    store.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Storage missing or full: keep the list in memory from now on, and drop
    // the saved copy so an older list doesn't come back after a reload.
    memoryOnly = true;
    memory = list;
    try {
      store?.removeItem(STORAGE_KEY);
    } catch {
      // Nothing more to do.
    }
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Tonight's list. Empty on the server and in the first render. */
export function useTonightList(): Movie[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** Adds a movie unless it is already on the list or the list is full. */
export function addMovie(movie: Movie) {
  const list = read();
  if (list.length >= LIST_MAX || list.some((m) => m.id === movie.id)) return;
  write([...list, movie]);
}

/** Removes a movie. Returns false if it was not on the list. */
export function removeMovie(id: number): boolean {
  const list = read();
  if (!list.some((m) => m.id === id)) return false;
  write(list.filter((m) => m.id !== id));
  return true;
}

export function clearList() {
  write(EMPTY);
}
